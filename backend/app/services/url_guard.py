"""
SSRF guard for server-side fetching of user-supplied targets.

The crawler and tech detector fetch arbitrary user-entered domains from the
machine running this backend. Without a guard, a target (or a public page
that redirects to one) could point the fetcher at loopback/private/link-local
addresses — e.g. cloud metadata at 169.254.169.254 or services on the user's
LAN. This module rejects non-public targets before any request is made,
re-checks every redirect hop via an httpx request event hook, and only
allows http/https on ports 80/443.

For legitimate local development (auditing http://localhost:3000), set
OMNI_ALLOW_PRIVATE_HOSTS=1 — never do that when the backend is reachable by
anyone other than the operator.
"""

import asyncio
import ipaddress
import os
import re
from urllib.parse import urlparse

ALLOW_PRIVATE_HOSTS = os.getenv("OMNI_ALLOW_PRIVATE_HOSTS", "").strip().lower() in ("1", "true", "yes")

ALLOWED_PORTS = {80, 443}
ALLOWED_SCHEMES = {"http", "https"}

_HOSTNAME_RE = re.compile(
    r"^(?=.{1,253}$)(?!-)[A-Za-z0-9-]{1,63}(?<!-)(\.(?!-)[A-Za-z0-9-]{1,63}(?<!-))+$"
)

# Cache of hostname -> resolved public IPs, so redirect hops to the same host
# don't re-resolve on every request.
_resolution_cache: dict[str, bool] = {}


class UnsafeTargetError(ValueError):
    """Raised when a fetch target is malformed or not a public host."""


def _ip_is_public(ip_str: str) -> bool:
    try:
        ip = ipaddress.ip_address(ip_str)
    except ValueError:
        return False
    # is_global is False for private, loopback, link-local (incl. cloud
    # metadata 169.254.169.254), multicast, reserved and unspecified ranges.
    return ip.is_global


def validate_hostname(host: str) -> str:
    """Sync validation of a bare hostname (no scheme/path/port).

    Returns the normalized hostname or raises UnsafeTargetError.
    """
    if host is None:
        raise UnsafeTargetError("Target host is required.")
    host = host.strip().lower().rstrip(".")
    if not host:
        raise UnsafeTargetError("Target host is required.")

    # IP literal (v4 or v6 without brackets)
    try:
        ip = ipaddress.ip_address(host)
    except ValueError:
        ip = None
    if ip is not None:
        if not ALLOW_PRIVATE_HOSTS and not ip.is_global:
            raise UnsafeTargetError(
                f"Refusing to fetch non-public IP target: {host}"
            )
        return host

    if not ALLOW_PRIVATE_HOSTS and (
        host == "localhost" or host.endswith(".localhost")
        or host.endswith(".local") or host.endswith(".internal")
        or host.endswith(".lan") or host.endswith(".home")
    ):
        raise UnsafeTargetError(f"Refusing to fetch local hostname: {host}")

    if not _HOSTNAME_RE.match(host):
        raise UnsafeTargetError(f"Invalid hostname: {host!r}")

    return host


def validate_fetch_url(url: str) -> str:
    """Sync validation of a full URL about to be fetched."""
    if not url or not isinstance(url, str):
        raise UnsafeTargetError("A target URL is required.")
    parsed = urlparse(url)
    if parsed.scheme.lower() not in ALLOWED_SCHEMES:
        raise UnsafeTargetError(f"Unsupported URL scheme: {parsed.scheme!r}")
    if not parsed.hostname:
        raise UnsafeTargetError("Target URL has no host.")
    validate_hostname(parsed.hostname)
    if parsed.port is not None and not ALLOW_PRIVATE_HOSTS and parsed.port not in ALLOWED_PORTS:
        raise UnsafeTargetError(
            f"Refusing to fetch non-standard port {parsed.port} on {parsed.hostname}."
        )
    return url


async def assert_host_resolves_public(host: str) -> None:
    """Resolve host and require every A/AAAA answer to be a public IP.

    Raises UnsafeTargetError if the host does not resolve or resolves to any
    non-public address (DNS-rebinding / internal-name protection).
    """
    host = validate_hostname(host)
    if ALLOW_PRIVATE_HOSTS:
        return

    # IP literals were already range-checked synchronously.
    try:
        ipaddress.ip_address(host)
        return
    except ValueError:
        pass

    if host in _resolution_cache:
        return

    loop = asyncio.get_running_loop()
    try:
        infos = await asyncio.wait_for(
            loop.getaddrinfo(host, None, proto=0), timeout=5.0
        )
    except Exception as exc:
        raise UnsafeTargetError(f"Target host does not resolve: {host}") from exc

    if not infos:
        raise UnsafeTargetError(f"Target host does not resolve: {host}")

    for info in infos:
        sockaddr = info[4]
        ip_str = sockaddr[0] if sockaddr else ""
        if ip_str and not _ip_is_public(ip_str):
            raise UnsafeTargetError(
                f"Refusing to fetch host {host} resolving to non-public IP {ip_str}."
            )
    _resolution_cache[host] = True


async def _guard_request_hook(request) -> None:
    """httpx request event hook: validate every request incl. redirect hops."""
    url = str(request.url)
    validate_fetch_url(url)
    await assert_host_resolves_public(request.url.host or "")


def ssrf_event_hooks() -> dict:
    """httpx event_hooks dict that enforces the guard on each request."""
    return {"request": [_guard_request_hook]}
