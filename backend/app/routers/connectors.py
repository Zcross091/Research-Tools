from fastapi import APIRouter, File, UploadFile, Form, HTTPException, Query
from typing import Optional
from app.models.schemas import FirstPartySummaryResponse
from app.services.connector_service import parse_gsc_csv, parse_ga4_csv, get_first_party_summary

router = APIRouter(prefix="/api/connectors", tags=["connectors"])

MAX_CSV_BYTES = 10 * 1024 * 1024  # 10 MiB hard cap on connector uploads

async def _read_csv_upload(file: UploadFile, label: str) -> str:
    if not (file.filename or "").lower().endswith('.csv'):
        raise HTTPException(status_code=400, detail=f"Only CSV files are accepted for {label} uploads.")
    raw = await file.read(MAX_CSV_BYTES + 1)
    if len(raw) > MAX_CSV_BYTES:
        raise HTTPException(status_code=413, detail=f"{label} CSV exceeds the 10 MiB upload limit.")
    return raw.decode("utf-8", errors="ignore")

@router.post("/gsc/upload")
async def upload_gsc_performance(
    domain: str = Form(..., max_length=253),
    file: UploadFile = File(...)
):
    """
    Upload Google Search Console Performance CSV export for a target domain.
    """
    content = await _read_csv_upload(file, "Google Search Console")
    parsed = parse_gsc_csv(content, domain)
    return {
        "status": "success",
        "message": f"Successfully parsed {len(parsed.get('queries', []))} GSC queries for {domain}.",
        "summary": parsed
    }

@router.post("/ga4/upload")
async def upload_ga4_traffic(
    domain: str = Form(..., max_length=253),
    file: UploadFile = File(...)
):
    """
    Upload Google Analytics 4 Traffic/Pages CSV export for a target domain.
    """
    content = await _read_csv_upload(file, "GA4")
    parsed = parse_ga4_csv(content, domain)
    return {
        "status": "success",
        "message": f"Successfully parsed GA4 traffic ({parsed.get('monthly_sessions')} sessions) for {domain}.",
        "summary": parsed
    }

@router.get("/summary", response_model=FirstPartySummaryResponse)
def get_connector_summary(domain: str = Query(..., max_length=253, description="Target domain name")):
    """
    Retrieves connected first-party dataset status (GSC & GA4) for a domain.
    """
    return get_first_party_summary(domain)
