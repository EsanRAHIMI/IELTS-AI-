"""Account-scoped IELTS Academic practice and adaptive daily assignments."""
from datetime import date, datetime, timedelta, timezone
from typing import Annotated
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field

import database as db
from auth.dependencies import current_user_id

router = APIRouter(prefix="/academic", tags=["academic"])

SKILLS = ("listening", "reading", "writing", "speaking")
BASE_MINUTES = (25, 25, 40, 15)
Band = Annotated[float, Field(ge=0, le=9, multiple_of=0.5)]
Minutes = Annotated[int, Field(ge=0, le=600)]


class Bands(BaseModel):
    listening: Band
    reading: Band
    writing: Band
    speaking: Band


class Practice(BaseModel):
    listening: Minutes = 0
    reading: Minutes = 0
    writing: Minutes = 0
    speaking: Minutes = 0


class StudyDay(BaseModel):
    date: str | None = None
    bands: Bands | None = None
    minutes: Practice
    notes: str = Field(default="", max_length=1500)


def local_day(zone: str) -> date:
    try:
        return datetime.now(timezone.utc).astimezone(ZoneInfo(zone)).date()
    except (ValueError, ZoneInfoNotFoundError):
        raise HTTPException(422, "Choose a valid time zone.") from None


def for_day(day: date, start: date, previous: list[dict]) -> dict:
    offset = max(0, (day - start).days)
    week = min(8, offset // 7 + 1)
    weekday = offset % 7 + 1
    latest_bands = next((row["bands"] for row in previous if row.get("bands")), None)
    recent = previous[:7]
    # Favour larger band gaps. Break ties using the least recent practice.
    def priority(skill: str):
        gap = 7 - latest_bands[skill] if latest_bands else 0
        minutes = sum(row["minutes"][skill] for row in recent)
        return gap, -minutes

    focus = max(SKILLS, key=priority) if previous else None
    minutes = dict(zip(SKILLS, BASE_MINUTES))
    if weekday == 7:
        minutes = {skill: 0 for skill in SKILLS}
        minutes[focus or "writing"] = 30
    elif focus and weekday != 6:
        donor = max((skill for skill in SKILLS if skill != focus), key=lambda skill: (
            latest_bands[skill] if latest_bands else 0, minutes[skill]
        ))
        minutes[donor] -= 10
        minutes[focus] += 10
    return {
        "date": day.isoformat(),
        "week": week,
        "day": weekday,
        "focus": focus,
        "minutes": minutes,
        "activity": "review" if weekday == 7 else "mock" if weekday == 6 else "practice",
        "cycleComplete": offset >= 56,
    }


async def practice_state(uid: str, today: date) -> dict:
    rows = db.col("academic_days")
    key = today.isoformat()
    cursor = rows.find({"userId": uid, "date": {"$lte": key}}, {"_id": 0, "userId": 0})
    recent = await cursor.sort("date", -1).limit(56).to_list(length=56)
    first = await rows.find_one({"userId": uid}, sort=[("date", 1)], projection={"date": 1})
    start = date.fromisoformat(first["date"]) if first else today
    before = [row for row in recent if row["date"] < key]
    today_plan = for_day(today, start, before)
    tomorrow = for_day(today + timedelta(days=1), start, recent)
    library = await db.col("academic_library").find_one({"_id": "active"}, {"counts": 1})
    if library:
        learner = await db.col("academic_learners").find_one({"_id": uid}) or {}
        level = learner.get("level", "B2")
        remaining = max(0, library["counts"][level] - len(learner.get("known", {}).get(level, [])))
        for plan, history in ((today_plan, before), (tomorrow, recent)):
            previous_minutes = sum(history[0]["minutes"].values()) if history else 105
            new_items = 10 if previous_minutes >= 80 else 5
            plan["sourcePractice"] = {
                "level": level, "items": min(new_items, remaining),
                "book": "mastery test" if plan["activity"] == "mock" else "workbook",
            }
    return {
        "today": today_plan,
        "tomorrow": tomorrow,
        "current": recent[0] if recent and recent[0]["date"] == key else None,
        "history": recent,
    }


@router.get("")
async def practice_overview(
    tz: str = Query(default="UTC", max_length=100), uid: str = Depends(current_user_id)
):
    return await practice_state(uid, local_day(tz))


@router.put("/today")
async def save_today(
    body: StudyDay, tz: str = Query(default="UTC", max_length=100), uid: str = Depends(current_user_id)
):
    today = local_day(tz)
    key = today.isoformat()
    if body.date and body.date != key:
        raise HTTPException(409, "The study date has changed. Reload your daily plan.")
    await db.col("academic_days").update_one(
        {"_id": f"{uid}:{key}", "userId": uid},
        {"$set": {"date": key, **body.model_dump(exclude={"date"})}, "$setOnInsert": {"userId": uid}},
        upsert=True,
    )
    return await practice_state(uid, today)
