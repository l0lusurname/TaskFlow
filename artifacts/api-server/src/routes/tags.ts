import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, tagsTable, taskTagsTable } from "@workspace/db";
import {
  CreateTagBody,
  UpdateTagParams,
  UpdateTagBody,
  DeleteTagParams,
  AddTagToTaskParams,
  RemoveTagFromTaskParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

// GET /tags
router.get("/tags", async (_req, res): Promise<void> => {
  const tags = await db.select().from(tagsTable).orderBy(tagsTable.name);
  res.json(tags);
});

// POST /tags
router.post("/tags", async (req, res): Promise<void> => {
  const parsed = CreateTagBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [tag] = await db
    .insert(tagsTable)
    .values({ name: parsed.data.name, color: parsed.data.color ?? "#6366f1" })
    .returning();

  res.status(201).json(tag);
});

// PATCH /tags/:id
router.patch("/tags/:id", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = UpdateTagParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = UpdateTagBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [tag] = await db
    .update(tagsTable)
    .set(parsed.data)
    .where(eq(tagsTable.id, params.data.id))
    .returning();

  if (!tag) {
    res.status(404).json({ error: "Tag not found" });
    return;
  }

  res.json(tag);
});

// DELETE /tags/:id
router.delete("/tags/:id", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = DeleteTagParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [tag] = await db.delete(tagsTable).where(eq(tagsTable.id, params.data.id)).returning();
  if (!tag) {
    res.status(404).json({ error: "Tag not found" });
    return;
  }

  res.sendStatus(204);
});

// POST /tasks/:taskId/tags/:tagId
router.post("/tasks/:taskId/tags/:tagId", async (req, res): Promise<void> => {
  const rawTaskId = Array.isArray(req.params.taskId) ? req.params.taskId[0] : req.params.taskId;
  const rawTagId = Array.isArray(req.params.tagId) ? req.params.tagId[0] : req.params.tagId;
  const params = AddTagToTaskParams.safeParse({
    taskId: parseInt(rawTaskId, 10),
    tagId: parseInt(rawTagId, 10),
  });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  await db
    .insert(taskTagsTable)
    .values({ taskId: params.data.taskId, tagId: params.data.tagId })
    .onConflictDoNothing();

  res.sendStatus(204);
});

// DELETE /tasks/:taskId/tags/:tagId
router.delete("/tasks/:taskId/tags/:tagId", async (req, res): Promise<void> => {
  const rawTaskId = Array.isArray(req.params.taskId) ? req.params.taskId[0] : req.params.taskId;
  const rawTagId = Array.isArray(req.params.tagId) ? req.params.tagId[0] : req.params.tagId;
  const params = RemoveTagFromTaskParams.safeParse({
    taskId: parseInt(rawTaskId, 10),
    tagId: parseInt(rawTagId, 10),
  });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  await db
    .delete(taskTagsTable)
    .where(
      eq(taskTagsTable.taskId, params.data.taskId)
    );

  res.sendStatus(204);
});

export default router;
