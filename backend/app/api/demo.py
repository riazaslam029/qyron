from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.domain import User
from app.schemas.schemas import DemoLoadRequest, LogBatchOut, UploadResponse
from app.services.demo_service import clear_synthetic_data, load_demo_scenario

router = APIRouter(prefix="/api/demo", tags=["Demo Environment"])


@router.post("/load", response_model=UploadResponse)
def load_demo(
    payload: DemoLoadRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    res = load_demo_scenario(db=db, user_id=current_user.id, scenario=payload.scenario)
    return UploadResponse(
        batch=LogBatchOut.model_validate(res["batch"]),
        auto_analysis_triggered=res["ml_run"] is not None,
        ml_run_id=res["ml_run"].id if res["ml_run"] else None,
        anomalies_detected=res["anomalies_detected"],
        incidents_created=res["incidents_created"],
    )


@router.delete("/clear")
def clear_demo(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return clear_synthetic_data(db=db, user_id=current_user.id)
