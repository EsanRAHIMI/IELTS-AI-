"""Shared CEFR sources. Review state is private to the authenticated learner."""
import asyncio
import hashlib
import hmac
from typing import Literal

from fastapi import APIRouter, Depends, File, Header, HTTPException, Query, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel, Field

import database as db
from auth.dependencies import current_user_id, get_current_user
from jobs.processor import cancel_jobs_for_source
from storage import s3_service
from sources.cefr_import import attach_level
from utils.serialization import now

router = APIRouter(prefix="/academic/library", tags=["academic"])
Level = Literal["A1", "A2", "B1", "B2", "C1", "C2"]
Role = Literal["reference", "workbook", "test", "answers"]
LEVELS = ("A1", "A2", "B1", "B2", "C1", "C2")
ROLES = ("reference", "workbook", "test", "answers")
DOCUMENTS = {f"{level}-{role}" for level in LEVELS for role in ROLES}
MAX_PDF_BYTES = 3_000_000
# Pin the one-time release key hash. All publication routes close when active.
PUBLICATION_DIGEST = "069a5921973d6bb8f6ef0e88919abbe2d08e1faa8fc5e4cddb435d237a7032f7"


class Item(BaseModel):
    text: str = Field(min_length=1, max_length=500)
    meaning: str = Field(min_length=1, max_length=700)
    category: str = Field(min_length=1, max_length=100)
    page: int = Field(ge=1, le=200)
    kind: Literal["word", "sentence"]


class Catalog(BaseModel):
    items: dict[Level, list[Item]]


class Review(BaseModel):
    known: bool


class LearnerLevel(BaseModel):
    level: Level


class Reset(BaseModel):
    email: str
    confirmation: Literal["DELETE STUDY DATA"]


async def authorize_publication(key: str = Header(default="", alias="X-Academic-Release")):
    digest = hashlib.sha256(key.encode()).hexdigest()
    if not hmac.compare_digest(digest, PUBLICATION_DIGEST):
        raise HTTPException(403, "Library publisher access is required.")
    if await catalog({"_id": 1}):
        raise HTTPException(409, "The shared library is already active.")


async def catalog(projection=None):
    return await db.col("academic_library").find_one({"_id": "active"}, projection)


@router.get("")
async def overview(user: dict = Depends(get_current_user)):
    active = await catalog({"counts": 1})
    imported = {source["cefrLevel"]: str(source["_id"]) async for source in db.sources().find(
        {"userId": user["id"], "type": "cefr", "status": "done"}, {"cefrLevel": 1},
    )}
    learner = await db.col("academic_learners").find_one({"_id": user["id"]}) or {}
    return {
        "available": active is not None,
        "level": learner.get("level", "B2"),
        "levels": [
            {
                "level": level,
                "sourceId": imported.get(level),
                "total": active["counts"][level],
                "known": len(learner.get("known", {}).get(level, [])),
                "documents": [f"{level}-{role}" for role in ROLES],
            }
            for level in LEVELS
        ] if active else [],
    }


@router.put("/level")
async def set_level(body: LearnerLevel, uid: str = Depends(current_user_id)):
    await db.col("academic_learners").update_one(
        {"_id": uid}, {"$set": {"level": body.level}}, upsert=True
    )
    return {"level": body.level}


@router.get("/items/{level}")
async def items(
    level: Level, start: int = Query(0, ge=0), limit: int = Query(20, ge=1, le=100),
    due: bool = False, kind: Literal["word", "sentence"] | None = None,
    q: str | None = Query(None, max_length=120), category: str | None = Query(None, max_length=100),
    uid: str = Depends(current_user_id),
):
    active = await catalog({f"items.{level}": 1})
    if not active:
        return {"items": [], "total": 0}
    learner = await db.col("academic_learners").find_one({"_id": uid}) or {}
    known = set(learner.get("known", {}).get(level, []))
    query = (q or "").strip().casefold()
    matches = [(index, row) for index, row in enumerate(active["items"][level])
               if (kind is None or row["kind"] == kind)]
    categories = sorted({row["category"] for _, row in matches}, key=str.casefold)
    entries = [
        {**row, "id": index, "known": index in known}
        for index, row in matches
        if (not due or index not in known)
        and (not category or row["category"] == category)
        and (not query or query in row["text"].casefold() or query in row["meaning"].casefold())
    ]
    return {"items": entries[start:start + limit], "total": len(entries), "categories": categories}


@router.post("/import/{level}")
async def import_level(level: Level, uid: str = Depends(current_user_id)):
    active = await catalog({f"items.{level}": 1})
    if not active:
        raise HTTPException(404, "The CEFR library is unavailable.")
    return await attach_level(uid, level, active["items"][level])


@router.put("/items/{level}/{item_id}")
async def review(level: Level, item_id: int, body: Review, uid: str = Depends(current_user_id)):
    active = await catalog({"counts": 1})
    if not active or not 0 <= item_id < active["counts"][level]:
        raise HTTPException(404, "Study item not found.")
    collection = db.col("academic_learners")
    field = f"known.{level}"
    if body.known:
        await collection.update_one({"_id": uid}, {"$addToSet": {field: item_id}}, upsert=True)
    else:
        await collection.update_one({"_id": uid}, {"$pull": {field: item_id}})
    return {"known": body.known}


@router.get("/pdf/{document}")
async def document_pdf(document: str, _: str = Depends(current_user_id)):
    if document not in DOCUMENTS or not await catalog({"_id": 1}):
        raise HTTPException(404, "Document not found.")
    pdf = await db.col("academic_pdfs").find_one({"_id": document})
    if not pdf:
        raise HTTPException(404, "Document not found.")
    return Response(
        content=pdf["pdf"], media_type="application/pdf", headers={
            "Content-Disposition": f'attachment; filename="{document}.pdf"',
            "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
        },
    )


@router.put("/publish/pdf/{document}")
async def upload_pdf(document: str, file: UploadFile = File(), _: str = Depends(authorize_publication)):
    if document not in DOCUMENTS:
        raise HTTPException(409, "The library has already been published or the document name is invalid.")
    data = await file.read(MAX_PDF_BYTES + 1)
    if len(data) > MAX_PDF_BYTES or not data.startswith(b"%PDF-"):
        raise HTTPException(422, "Choose an original PDF under 3 MB.")
    await db.col("academic_pdfs").update_one({"_id": document}, {"$set": {"pdf": data}}, upsert=True)
    return {"document": document}


@router.put("/publish")
async def publish(body: Catalog, _: str = Depends(authorize_publication)):
    if set(body.items) != set(LEVELS) or any(not 1 <= len(rows) <= 6000 for rows in body.items.values()):
        raise HTTPException(422, "Provide study items for all six CEFR levels.")
    if sum(len(row.text.encode()) + len(row.meaning.encode()) + 240
           for rows in body.items.values() for row in rows) > 10_000_000:
        raise HTTPException(422, "Catalog is too large.")
    if await db.col("academic_pdfs").count_documents({"_id": {"$in": list(DOCUMENTS)}}) != len(DOCUMENTS):
        raise HTTPException(409, "Upload all 24 PDFs before activating the library.")
    await db.col("academic_library").update_one(
        {"_id": "active"}, {"$setOnInsert": {"items": body.model_dump()["items"],
                                         "counts": {level: len(rows) for level, rows in body.items.items()}}}, upsert=True,
    )
    return {"active": True}


# Only these private collections are reset. Shared CEFR PDFs and items have
# no userId and are deliberately excluded.
PRIVATE_COLLECTIONS = (
    "jobs", "source_chunks", "source_pages", "sources", "vocabulary", "phrases",
    "sentence_patterns", "learning_cards", "review_history", "daily_plans",
    "study_progress", "quiz_progress", "academic_days",
)


@router.post("/reset")
async def reset(body: Reset, user: dict = Depends(get_current_user)):
    if body.email.strip().lower() != user["email"].lower():
        raise HTTPException(422, "Enter the email of your signed-in account.")
    uid = user["id"]
    scope = {"userId": uid}
    if await db.sources().find_one({**scope, "type": "cefr", "importLeaseUntil": {"$gt": now()}}):
        raise HTTPException(409, "A CEFR level is being added. Wait for it to finish and try again.")
    async for source in db.sources().find(scope):
        await cancel_jobs_for_source(uid, str(source["_id"]))
        key = source.get("s3Key")
        if key and (s3_service.enabled() or await asyncio.to_thread(s3_service.object_exists, key)):
            if not await asyncio.to_thread(s3_service.delete_object, key):
                raise HTTPException(502, "A stored source could not be deleted. Try again.")
    removed = {}
    for name in PRIVATE_COLLECTIONS:
        removed[name] = (await db.col(name).delete_many(scope)).deleted_count
    await db.col("academic_learners").delete_one({"_id": uid})
    return {"removed": removed}
