import { Router, type IRouter } from "express";
import { eq, and, desc } from "drizzle-orm";
import { db, taskActivitiesTable, tasksTable } from "@workspace/db";
import {
  ListTaskActivitiesParams,
  AddTaskCommentParams,
  AddTaskCommentBody,
  DeleteTaskActivityParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

// GET /tasks/:taskId/activities
router.get("/tasks/:taskId/activities", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.taskId) ? req.params.taskId[0] : req.params.taskId;
  const params = ListTaskActivitiesParams.safeParse({ taskId: parseInt(raw, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [task] = await db.select({ id: tasksTable.id }).from(tasksTable).where(eq(tasksTable.id, params.data.taskId));
  if (!task) {
    res.status(404).json({ error: "Task not found" });
    return;
  }

  const activities = await db
    .select()
    .from(taskActivitiesTable)
    .where(eq(taskActivitiesTable.taskId, params.data.taskId))
    .orderBy(desc(taskActivitiesTable.createdAt));

  res.json(activities);
});

// POST /tasks/:taskId/activities  (comment)
router.post("/tasks/:taskId/activities", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.taskId) ? req.params.taskId[0] : req.params.taskId;
  const params = AddTaskCommentParams.safeParse({ taskId: parseInt(raw, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = AddTaskCommentBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [task] = await db.select({ id: tasksTable.id }).from(tasksTable).where(eq(tasksTable.id, params.data.taskId));
  if (!task) {
    res.status(404).json({ error: "Task not found" });
    return;
  }

  const [activity] = await db
    .insert(taskActivitiesTable)
    .values({ taskId: params.data.taskId, type: "comment", content: parsed.data.content })
    .returning();

  res.status(201).json(activity);
});

// DELETE /tasks/:taskId/activities/:id  (comments only)
router.delete("/tasks/:taskId/activities/:id", async (req, res): Promise<void> => {
  const rawTaskId = Array.isArray(req.params.taskId) ? req.params.taskId[0] : req.params.taskId;
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = DeleteTaskActivityParams.safeParse({
    taskId: parseInt(rawTaskId, 10),
    id: parseInt(rawId, 10),
  });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [activity] = await db
    .delete(taskActivitiesTable)
    .where(
      and(
        eq(taskActivitiesTable.id, params.data.id),
        eq(taskActivitiesTable.taskId, params.data.taskId),
        eq(taskActivitiesTable.type, "comment")
      )
    )
    .returning();

  if (!activity) {
    res.status(404).json({ error: "Activity not found or not a comment" });
    return;
  }

  res.sendStatus(204);
});

export { router as activitiesRouter };
