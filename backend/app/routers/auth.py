from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import User
from ..seed import DEMO_EMAIL, reset_user_data
from ..security import check_password, current_user, hash_password, make_token
from ..serializers import user_out

router = APIRouter(tags=["auth"])
DEFAULT_PREFS = {"diet": [], "allergens": [], "householdSize": 2, "alertDays": 2, "notifications": False}


class RegisterIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    email: EmailStr
    password: str = Field(min_length=6, max_length=72)


class LoginIn(BaseModel):
    email: str
    password: str


class PrefsIn(BaseModel):
    diet: list[str] | None = None
    allergens: list[str] | None = None
    householdSize: int | None = Field(default=None, ge=1, le=20)
    alertDays: int | None = Field(default=None, ge=0, le=14)
    notifications: bool | None = None


class PasswordIn(BaseModel):
    current: str
    new: str = Field(min_length=6, max_length=72)


class ProfileIn(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)


@router.post("/auth/register")
def register(body: RegisterIn, db: Session = Depends(get_db)):
    email = body.email.lower()
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(409, "An account with this email already exists")
    u = User(name=body.name.strip(), email=email, password_hash=hash_password(body.password), prefs=dict(DEFAULT_PREFS))
    db.add(u)
    db.commit()
    return {"user": user_out(u), "token": make_token(u.id)}


@router.post("/auth/login")
def login(body: LoginIn, db: Session = Depends(get_db)):
    u = db.scalar(select(User).where(User.email == body.email.strip().lower()))
    if not u or not check_password(body.password, u.password_hash):
        raise HTTPException(401, "Incorrect email or password")
    return {"user": user_out(u), "token": make_token(u.id)}


@router.get("/auth/me")
def me(user: User = Depends(current_user)):
    return user_out(user)


@router.patch("/users/me/preferences")
def update_prefs(body: PrefsIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    user.prefs = {**user.prefs, **body.model_dump(exclude_none=True)}
    db.commit()
    return user_out(user)


@router.patch("/users/me")
def update_profile(body: ProfileIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if body.name:
        user.name = body.name.strip()
    db.commit()
    return user_out(user)


@router.post("/users/me/password")
def change_password(body: PasswordIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if user.email == DEMO_EMAIL:
        raise HTTPException(403, "The shared demo account keeps its password")
    if not check_password(body.current, user.password_hash):
        raise HTTPException(400, "Your current password isn’t right")
    user.password_hash = hash_password(body.new)
    db.commit()
    return {"ok": True}


@router.post("/users/me/reset-demo")
def reset_demo(user: User = Depends(current_user), db: Session = Depends(get_db)):
    if user.email != DEMO_EMAIL:
        raise HTTPException(403, "Only the demo account can be reset")
    reset_user_data(db, user)
    return {"ok": True}
