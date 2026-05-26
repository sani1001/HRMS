from fastapi import APIRouter
from app.api.v1.endpoints import auth, attendance, dashboard, wall, profile, identity, team, upload, admin, resignation, salary, reimbursement, it_support, hr, leaves

api_router = APIRouter()
api_router.include_router(auth.router, prefix="/auth", tags=["auth"])
api_router.include_router(attendance.router, prefix="/attendance", tags=["attendance"])
api_router.include_router(dashboard.router, prefix="/dashboard", tags=["dashboard"])
api_router.include_router(wall.router, prefix="/wall", tags=["wall"])
api_router.include_router(profile.router, prefix="/profile", tags=["profile"])
api_router.include_router(identity.router, prefix="/identity-docs", tags=["identity"])
api_router.include_router(team.router, prefix="/team", tags=["team"])
api_router.include_router(upload.router, prefix="/upload", tags=["upload"])
api_router.include_router(admin.router, prefix="/admin/dev", tags=["admin-developer"])
api_router.include_router(resignation.router, prefix="/resignation", tags=["resignation"])
api_router.include_router(salary.router, prefix="/salary", tags=["salary"])
api_router.include_router(reimbursement.router, prefix="/reimbursements", tags=["reimbursements"])
api_router.include_router(it_support.router, prefix="/it-support", tags=["it-support"])
api_router.include_router(hr.router, prefix="/hr", tags=["hr"])
api_router.include_router(leaves.router, prefix="/leaves", tags=["leaves"])
