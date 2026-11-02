from typing import List, Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.models.domain import AssistantMessage, User
from app.schemas.schemas import AssistantMessageOut, AssistantQueryRequest
from app.services.assistant_service import generate_assistant_reply

router = APIRouter(prefix="/api/assistant", tags=["AI Assistant"])


@router.post("/query", response_model=AssistantMessageOut)
async def query_assistant(
    payload: AssistantQueryRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    user_msg = AssistantMessage(
        user_id=current_user.id,
        incident_id=payload.incident_id,
        role="user",
        content=payload.question.strip(),
        evidence_refs=[],
        model_used="user",
    )
    db.add(user_msg)
    db.flush()

    reply_text, refs, model_used = await generate_assistant_reply(
        db=db,
        user_id=current_user.id,
        question=payload.question,
        incident_id=payload.incident_id,
    )

    assistant_msg = AssistantMessage(
        user_id=current_user.id,
        incident_id=payload.incident_id,
        role="assistant",
        content=reply_text,
        evidence_refs=refs,
        model_used=model_used,
    )
    db.add(assistant_msg)
    db.commit()
    db.refresh(assistant_msg)
    return AssistantMessageOut.model_validate(assistant_msg)


@router.get("/history", response_model=List[AssistantMessageOut])
def get_assistant_history(
    incident_id: Optional[int] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = db.query(AssistantMessage).filter(AssistantMessage.user_id == current_user.id)
    if incident_id is not None:
        query = query.filter(AssistantMessage.incident_id == incident_id)
    msgs = query.order_by(AssistantMessage.created_at.asc(), AssistantMessage.id.asc()).limit(100).all()
    return [AssistantMessageOut.model_validate(m) for m in msgs]
