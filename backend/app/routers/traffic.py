from fastapi import APIRouter, Query, HTTPException
from app.models.schemas import TrafficResponse
from app.services.traffic_service import analyze_domain_traffic

router = APIRouter(prefix="/api/traffic", tags=["Website & Competitor Intelligence"])

@router.get("/analyze", response_model=TrafficResponse)
async def analyze_traffic(domain: str = Query(..., max_length=253, description="Website domain e.g. stripe.com or nike.com")):
    try:
        return await analyze_domain_traffic(domain)
    except ValueError as e:
        # Malformed / non-public target rejected by validation or SSRF guard.
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to analyze domain: {str(e)}")

