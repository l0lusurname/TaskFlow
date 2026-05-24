import { Router, type IRouter } from "express";
import { eq, and } from "drizzle-orm";
import { db, subtasksTable } from "@workspace/db";
import {
  ListSubtasksParams,
  CreateSubtaskParams,
  CreateSubtaskBody,
  UpdateSubtaskParams,
  UpdateSubtaskBody,
  DeleteSubtaskParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

// GET /tasks/:taskId/subtasks
router.get("/tasks/:taskId/subtasks", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.taskId) ? req.params.taskId[0] : req.params.taskId;
  const params = ListSubtasksParams.safeParse({ taskId: parseInt(raw, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const subtasks = await db
    .select()
    .from(subtasksTable)
    .where(eq(subtasksTable.taskId, params.data.taskId))
    .orderBy(subtasksTable.position);

  res.json(subtasks);
});

// POST /tasks/:taskId/subtasks
router.post("/tasks/:taskId/subtasks", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.taskId) ? req.params.taskId[0] : req.params.taskId;
  const params = CreateSubtaskParams.safeParse({ taskId: parseInt(raw, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = CreateSubtaskBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const existing = await db
    .select({ position: subtasksTable.position })
    .from(subtasksTable)
    .where(eq(subtasksTable.taskId, params.data.taskId))
    .orderBy(subtasksTable.position);

  const maxPosition = existing.length > 0 ? Math.max(...existing.map((s) => s.position)) + 1 : 0;

  const [subtask] = await db
    .insert(subtasksTable)
    .values({ taskId: params.data.taskId, title: parsed.data.title, position: maxPosition })
    .returning();

  res.status(201).json(subtask);
});

// PATCH /tasks/:taskId/subtasks/:id
router.patch("/tasks/:taskId/subtasks/:id", async (req, res): Promise<void> => {
  const rawTaskId = Array.isArray(req.params.taskId) ? req.params.taskId[0] : req.params.taskId;
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = UpdateSubtaskParams.safeParse({
    taskId: parseInt(rawTaskId, 10),
    id: parseInt(rawId, 10),
  });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = UpdateSubtaskBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [subtask] = await db
    .update(subtasksTable)
    .set(parsed.data)
    .where(and(eq(subtasksTable.id, params.data.id), eq(subtasksTable.taskId, params.data.taskId)))
    .returning();

  if (!subtask) {
    res.status(404).json({ error: "Subtask not found" });
    return;
  }

  res.json(subtask);
});

// DELETE /tasks/:taskId/subtasks/:id
router.delete("/tasks/:taskId/subtasks/:id", async (req, res): Promise<void> => {
  const rawTaskId = Array.isArray(req.params.taskId) ? req.params.taskId[0] : req.params.taskId;
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = DeleteSubtaskParams.safeParse({
    taskId: parseInt(rawTaskId, 10),
    id: parseInt(rawId, 10),
  });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [subtask] = await db
    .delete(subtasksTable)
    .where(and(eq(subtasksTable.id, params.data.id), eq(subtasksTable.taskId, params.data.taskId)))
    .returning();

  if (!subtask) {
    res.status(404).json({ error: "Subtask not found" });
    return;
  }

  res.sendStatus(204);
});

export default router;
