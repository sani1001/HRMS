from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from typing import List, Optional
from pydantic import BaseModel
from app.core.database import get_db
from app.api.dependencies.auth import get_current_user
from app.models.user import User
from app.models.employee_profile import EmployeeProfile

router = APIRouter()


class TeamMember(BaseModel):
    id: int
    first_name: str
    last_name: str
    designation: Optional[str] = None
    department: Optional[str] = None
    photo_url: Optional[str] = None
    is_self: bool = False

    model_config = {"from_attributes": True}


class HierarchyResponse(BaseModel):
    chain: List[TeamMember]       # top-down: topmost manager first, employee last
    direct_reports: List[TeamMember]  # employees who report to current user


def _member(user: User, profile: Optional[EmployeeProfile], is_self=False) -> TeamMember:
    return TeamMember(
        id=user.id,
        first_name=user.first_name,
        last_name=user.last_name,
        designation=profile.designation if profile else None,
        department=profile.department if profile else None,
        photo_url=profile.photo_url if profile else None,
        is_self=is_self,
    )


@router.get("/hierarchy", response_model=HierarchyResponse)
def get_hierarchy(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    my_profile = db.query(EmployeeProfile).filter(EmployeeProfile.user_id == current_user.id).first()

    # Build upward chain (walk manager_id links, max 10 levels to avoid loops)
    chain: List[TeamMember] = []
    visited = set()
    node_user = current_user
    node_profile = my_profile

    while True:
        chain.insert(0, _member(node_user, node_profile, is_self=(node_user.id == current_user.id)))
        visited.add(node_user.id)
        if not node_profile or not node_profile.manager_id:
            break
        if node_profile.manager_id in visited or len(chain) >= 10:
            break
        manager_user = db.query(User).filter(User.id == node_profile.manager_id).first()
        if not manager_user:
            break
        manager_profile = db.query(EmployeeProfile).filter(EmployeeProfile.user_id == manager_user.id).first()
        node_user = manager_user
        node_profile = manager_profile

    # Direct reports: employees whose manager_id = current user
    report_profiles = (
        db.query(EmployeeProfile)
        .filter(EmployeeProfile.manager_id == current_user.id)
        .all()
    )
    direct_reports: List[TeamMember] = []
    for rp in report_profiles:
        ru = db.query(User).filter(User.id == rp.user_id).first()
        if ru:
            direct_reports.append(_member(ru, rp))

    return HierarchyResponse(chain=chain, direct_reports=direct_reports)
