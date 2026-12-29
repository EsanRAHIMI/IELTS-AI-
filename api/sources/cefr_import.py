"""Attach the published CEFR reference entries to a learner's own library."""
from datetime import timedelta
from hashlib import sha256

from bson import ObjectId
from fastapi import HTTPException
from pymongo import UpdateOne
from pymongo.errors import BulkWriteError

import database as db
from utils.serialization import now


async def write_entries(collection, updates):
    for index in range(0, len(updates), 250):
        batch = updates[index:index + 250]
        try:
            await collection.bulk_write(batch, ordered=False)
        except BulkWriteError as exc:
            details = exc.details or {}
            errors = details.get("writeErrors") or []
            if not errors or details.get("writeConcernErrors") or any(error["code"] != 11000 for error in errors):
                raise
            # A simultaneous personal source extraction may have added the same key.
            await collection.bulk_write([batch[error["index"]] for error in errors], ordered=False)


async def attach_level(uid: str, level: str, rows: list[dict]) -> dict:
    source_id = ObjectId(sha256(f"cefr:{uid}:{level}".encode()).hexdigest()[:24])
    source = {"_id": source_id, "userId": uid}
    sid = str(source_id)
    timestamp = now()
    sources = db.sources()
    await sources.update_one(source, {"$setOnInsert": {
        "title": f"CEFR {level} reference book", "type": "cefr", "cefrLevel": level,
        "frozen": True, "status": "pending", "createdAt": timestamp, "updatedAt": timestamp,
    }}, upsert=True)
    saved = await sources.find_one(source)
    if saved and saved["status"] == "done":
        return {"sourceId": sid, "alreadyImported": True, **saved.get("stats", {})}

    claimed = await sources.update_one({
        **source,
        "status": {"$ne": "done"},
        "$or": [{"importLeaseUntil": {"$exists": False}}, {"importLeaseUntil": {"$lte": timestamp}}],
    }, {"$set": {"status": "processing", "importLeaseUntil": timestamp + timedelta(minutes=5)}})
    if not claimed.matched_count:
        raise HTTPException(409, "This level is being added. Check My sources or try again shortly.")

    words, sentences = [], []
    try:
        for row in rows:
            text = row["text"].strip()
            is_sentence = row["kind"] == "sentence"
            key = {"sentence": text} if is_sentence else {"lemma": text.casefold()}
            fields = ({ "template": text, "section": "Academic", "category": row["category"], "usefulness": 0 }
                      if is_sentence else {
                          "word": text, "frequency": 1, "difficulty": level, "partOfSpeech": "",
                          "simpleEnglishMeaning": "", "collocations": [], "examples": [],
                          "commonMistakes": [], "ieltsUseCases": [], "aiEnriched": False,
                      })
            change = {
                "$setOnInsert": {
                    **fields, "persianMeaning": row["meaning"], "priorityScore": 0,
                    "status": "new", "hidden": False, "important": False, "createdAt": timestamp,
                },
                "$addToSet": {
                    "sourceIds": sid, "cefrLevels": level,
                    "cefrRefs": {"sourceId": sid, "level": level, "page": row["page"],
                                 "category": row["category"], "meaning": row["meaning"]},
                },
                "$set": {"updatedAt": timestamp},
            }
            (sentences if is_sentence else words).append(UpdateOne({"userId": uid, **key}, change, upsert=True))
        word_col, sentence_col = db.vocab(), db.patterns()
        await write_entries(word_col, words)
        await write_entries(sentence_col, sentences)
        linked = {"userId": uid, "sourceIds": sid}
        stats = {"wordsExtracted": await word_col.count_documents(linked),
                 "patternsExtracted": await sentence_col.count_documents(linked)}
        await sources.update_one(source, {
            "$set": {"status": "done", "frozen": False, "stats": stats, "processedAt": now(), "updatedAt": now()},
            "$unset": {"importLeaseUntil": ""},
        })
    except Exception:
        await sources.update_one(source, {
            "$set": {"status": "error", "updatedAt": now()},
            "$unset": {"importLeaseUntil": ""},
        })
        raise
    return {"sourceId": sid, "alreadyImported": False, **stats}
