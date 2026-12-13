from fastapi import APIRouter, Query, HTTPException
from app.models.schemas import SocialResponse, VideoSEOAnalysis
from app.services.social_service import analyze_creator, scrape_youtube_video_tags

router = APIRouter(prefix="/api/social", tags=["Social & Video Creator Intelligence"])

@router.get("/analyze", response_model=SocialResponse)
async def analyze_social(query: str = Query(..., max_length=500, description="YouTube channel handle, name, or video URL")):
    try:
        return await analyze_creator(query)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to analyze social creator: {str(e)}")

@router.get("/tags", response_model=VideoSEOAnalysis)
@router.get("/video-tags", response_model=VideoSEOAnalysis)
async def get_video_tags(
    video_id: str = Query(None, max_length=500, description="11-character YouTube video ID or URL"),
    url: str = Query(None, max_length=500, description="Alias used by the frontend fetcher")
):
    target = video_id or url
    if not target:
        raise HTTPException(status_code=422, detail="Provide video_id (or url) query parameter.")
    try:
        return await scrape_youtube_video_tags(target)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to extract video tags: {str(e)}")

