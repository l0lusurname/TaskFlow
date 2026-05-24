import { Router, type IRouter } from "express";
import { eq, and, sql, lt, isNotNull } from "drizzle-orm";
import { db, tasksTable, categoriesTable, subtasksTable, taskTagsTable, tagsTable, taskActivitiesTable } from "@workspace/db";
import {
  CreateTaskParams,
  CreateTaskBody,
  GetTaskParams,
  UpdateTaskParams,
  UpdateTaskBody,
  DeleteTaskParams,
  MoveTaskParams,
  MoveTaskBody,
  ArchiveTaskParams,
  ReorderTasksParams,
  ReorderTasksBody,
  ListTasksQueryParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

async function getTaskWithTags(taskId: number) {
  const [task] = await db.select().from(tasksTable).where(eq(tasksTable.id, taskId));
  if (!task) return null;

  const tagRows = await db
    .select({ id: tagsTable.id, name: tagsTable.name, color: tagsTable.color, createdAt: tagsTable.createdAt })
    .from(taskTagsTable)
    .innerJoin(tagsTable, eq(taskTagsTable.tagId, tagsTable.id))
    .where(eq(taskTagsTable.taskId, taskId));

  const subtaskRows = await db
    .select({ completed: subtasksTable.completed })
    .from(subtasksTable)
    .where(eq(subtasksTable.taskId, taskId));

  return {
    ...task,
    tags: tagRows,
    subtaskCount: subtaskRows.length,
    completedSubtaskCount: subtaskRows.filter((s) => s.completed).length,
  };
}

// GET /tasks
router.get("/tasks", async (req, res): Promise<void> => {
  const params = ListTasksQueryParams.safeParse(req.query);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const { boardId, categoryId, priority, search, tagId, archived } = params.data;

  let query = db.select().from(tasksTable).$dynamic();

  const conditions = [];
  if (boardId !== undefined) conditions.push(eq(tasksTable.boardId, boardId));
  if (categoryId !== undefined) conditions.push(eq(tasksTable.categoryId, categoryId));
  if (priority !== undefined) conditions.push(eq(tasksTable.priority, priority));
  if (archived !== undefined) conditions.push(eq(tasksTable.archived, archived));
  else conditions.push(eq(tasksTable.archived, false));

  if (conditions.length > 0) {
    query = query.where(and(...conditions));
  }

  let tasks = await query.orderBy(tasksTable.position);

  if (search) {
    const s = search.toLowerCase();
    tasks = tasks.filter(
      (t) => t.title.toLowerCase().includes(s) || (t.description ?? "").toLowerCase().includes(s)
    );
  }

  // Fetch tags and subtask counts
  const taskIds = tasks.map((t) => t.id);
  let taskTagMap: Record<number, { id: number; name: string; color: string; createdAt: Date }[]> = {};
  let subtaskCountMap: Record<number, { total: number; completed: number }> = {};

  if (taskIds.length > 0) {
    const tagRows = await db
      .select({ taskId: taskTagsTable.taskId, id: tagsTable.id, name: tagsTable.name, color: tagsTable.color, createdAt: tagsTable.createdAt })
      .from(taskTagsTable)
      .innerJoin(tagsTable, eq(taskTagsTable.tagId, tagsTable.id))
      .where(sql`${taskTagsTable.taskId} = ANY(ARRAY[${sql.join(taskIds.map(id => sql`${id}`), sql`, `)}]::int[])`);

    for (const row of tagRows) {
      if (!taskTagMap[row.taskId]) taskTagMap[row.taskId] = [];
      taskTagMap[row.taskId].push({ id: row.id, name: row.name, color: row.color, createdAt: row.createdAt });
    }

    if (tagId !== undefined) {
      const filteredIds = new Set(tagRows.filter((r) => r.id === tagId).map((r) => r.taskId));
      tasks = tasks.filter((t) => filteredIds.has(t.id));
    }

    const subtaskRows = await db
      .select({ taskId: subtasksTable.taskId, completed: subtasksTable.completed })
      .from(subtasksTable)
      .where(sql`${subtasksTable.taskId} = ANY(ARRAY[${sql.join(taskIds.map(id => sql`${id}`), sql`, `)}]::int[])`);

    for (const row of subtaskRows) {
      if (!subtaskCountMap[row.taskId]) subtaskCountMap[row.taskId] = { total: 0, completed: 0 };
      subtaskCountMap[row.taskId].total++;
      if (row.completed) subtaskCountMap[row.taskId].completed++;
    }
  }

  const result = tasks.map((t) => ({
    ...t,
    tags: taskTagMap[t.id] ?? [],
    subtaskCount: subtaskCountMap[t.id]?.total ?? 0,
    completedSubtaskCount: subtaskCountMap[t.id]?.completed ?? 0,
  }));

  res.json(result);
});

// POST /categories/:categoryId/tasks
router.post("/categories/:categoryId/tasks", async (req, res): Promise<void> => {
  const rawCatId = Array.isArray(req.params.categoryId) ? req.params.categoryId[0] : req.params.categoryId;
  const params = CreateTaskParams.safeParse({ categoryId: parseInt(rawCatId, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = CreateTaskBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [category] = await db.select().from(categoriesTable).where(eq(categoriesTable.id, params.data.categoryId));
  if (!category) {
    res.status(404).json({ error: "Category not found" });
    return;
  }

  // Max position in this category
  const existing = await db
    .select({ position: tasksTable.position })
    .from(tasksTable)
    .where(eq(tasksTable.categoryId, params.data.categoryId))
    .orderBy(tasksTable.position);
  const maxPosition = existing.length > 0 ? Math.max(...existing.map((t) => t.position)) + 1 : 0;

  const [task] = await db
    .insert(tasksTable)
    .values({
      categoryId: params.data.categoryId,
      boardId: category.boardId,
      title: parsed.data.title,
      description: parsed.data.description ?? null,
      notes: parsed.data.notes ?? null,
      priority: parsed.data.priority ?? "medium",
      status: parsed.data.status ?? "todo",
      position: maxPosition,
      dueDate: parsed.data.dueDate ? new Date(parsed.data.dueDate) : null,
      estimatedMinutes: parsed.data.estimatedMinutes ?? null,
    })
    .returning();

  await db.insert(taskActivitiesTable).values({
    taskId: task.id,
    type: "created",
    content: `Task created: "${task.title}"`,
  });

  res.status(201).json({ ...task, tags: [], subtaskCount: 0, completedSubtaskCount: 0 });
});

// GET /tasks/:id
router.get("/tasks/:id", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = GetTaskParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const task = await getTaskWithTags(params.data.id);
  if (!task) {
    res.status(404).json({ error: "Task not found" });
    return;
  }

  const subtasks = await db
    .select()
    .from(subtasksTable)
    .where(eq(subtasksTable.taskId, params.data.id))
    .orderBy(subtasksTable.position);

  res.json({ ...task, subtasks });
});

// PATCH /tasks/:id
router.patch("/tasks/:id", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = UpdateTaskParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = UpdateTaskBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [oldTask] = await db.select().from(tasksTable).where(eq(tasksTable.id, params.data.id));
  if (!oldTask) {
    res.status(404).json({ error: "Task not found" });
    return;
  }

  const updateData: Record<string, unknown> = { updatedAt: new Date() };
  if (parsed.data.title !== undefined) updateData.title = parsed.data.title;
  if (parsed.data.description !== undefined) updateData.description = parsed.data.description;
  if (parsed.data.notes !== undefined) updateData.notes = parsed.data.notes;
  if (parsed.data.priority !== undefined) updateData.priority = parsed.data.priority;
  if (parsed.data.status !== undefined) updateData.status = parsed.data.status;
  if (parsed.data.dueDate !== undefined) updateData.dueDate = parsed.data.dueDate ? new Date(parsed.data.dueDate) : null;
  if (parsed.data.estimatedMinutes !== undefined) updateData.estimatedMinutes = parsed.data.estimatedMinutes;
  if (parsed.data.categoryId !== undefined) updateData.categoryId = parsed.data.categoryId;

  const [task] = await db.update(tasksTable).set(updateData).where(eq(tasksTable.id, params.data.id)).returning();

  if (!task) {
    res.status(404).json({ error: "Task not found" });
    return;
  }

  // Auto-log meaningful changes
  const activityEntries: { taskId: number; type: string; content: string }[] = [];
  if (parsed.data.status !== undefined && parsed.data.status !== oldTask.status) {
    const labels: Record<string, string> = { todo: "To Do", in_progress: "In Progress", in_review: "In Review", done: "Done" };
    activityEntries.push({ taskId: task.id, type: "status_changed", content: `Status changed from "${labels[oldTask.status] ?? oldTask.status}" to "${labels[parsed.data.status] ?? parsed.data.status}"` });
  }
  if (parsed.data.priority !== undefined && parsed.data.priority !== oldTask.priority) {
    activityEntries.push({ taskId: task.id, type: "priority_changed", content: `Priority changed from "${oldTask.priority}" to "${parsed.data.priority}"` });
  }
  if (parsed.data.title !== undefined && parsed.data.title !== oldTask.title) {
    activityEntries.push({ taskId: task.id, type: "title_changed", content: `Title changed from "${oldTask.title}" to "${parsed.data.title}"` });
  }
  if (activityEntries.length > 0) {
    await db.insert(taskActivitiesTable).values(activityEntries);
  }

  const result = await getTaskWithTags(task.id);
  res.json(result);
});

// DELETE /tasks/:id
router.delete("/tasks/:id", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = DeleteTaskParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [task] = await db.delete(tasksTable).where(eq(tasksTable.id, params.data.id)).returning();
  if (!task) {
    res.status(404).json({ error: "Task not found" });
    return;
  }

  res.sendStatus(204);
});

// PATCH /tasks/:id/move
router.patch("/tasks/:id/move", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = MoveTaskParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = MoveTaskBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [category] = await db.select().from(categoriesTable).where(eq(categoriesTable.id, parsed.data.categoryId));
  if (!category) {
    res.status(404).json({ error: "Category not found" });
    return;
  }

  let position = parsed.data.position;
  if (position === undefined || position === null) {
    const existing = await db
      .select({ position: tasksTable.position })
      .from(tasksTable)
      .where(eq(tasksTable.categoryId, parsed.data.categoryId))
      .orderBy(tasksTable.position);
    position = existing.length > 0 ? Math.max(...existing.map((t) => t.position)) + 1 : 0;
  }

  const [task] = await db
    .update(tasksTable)
    .set({ categoryId: parsed.data.categoryId, boardId: category.boardId, position, updatedAt: new Date() })
    .where(eq(tasksTable.id, params.data.id))
    .returning();

  if (!task) {
    res.status(404).json({ error: "Task not found" });
    return;
  }

  const result = await getTaskWithTags(task.id);
  res.json(result);
});

// PATCH /tasks/:id/archive
router.patch("/tasks/:id/archive", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = ArchiveTaskParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [existing] = await db.select().from(tasksTable).where(eq(tasksTable.id, params.data.id));
  if (!existing) {
    res.status(404).json({ error: "Task not found" });
    return;
  }

  const [task] = await db
    .update(tasksTable)
    .set({ archived: !existing.archived, updatedAt: new Date() })
    .where(eq(tasksTable.id, params.data.id))
    .returning();

  const result = await getTaskWithTags(task.id);
  res.json(result);
});

// PATCH /categories/:categoryId/tasks/reorder
router.patch("/categories/:categoryId/tasks/reorder", async (req, res): Promise<void> => {
  const rawCatId = Array.isArray(req.params.categoryId) ? req.params.categoryId[0] : req.params.categoryId;
  const params = ReorderTasksParams.safeParse({ categoryId: parseInt(rawCatId, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = ReorderTasksBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  await Promise.all(
    parsed.data.orderedIds.map((id, index) =>
      db.update(tasksTable).set({ position: index }).where(eq(tasksTable.id, id))
    )
  );

  const tasks = await db
    .select()
    .from(tasksTable)
    .where(eq(tasksTable.categoryId, params.data.categoryId))
    .orderBy(tasksTable.position);

  const taskIds = tasks.map((t) => t.id);
  let taskTagMap: Record<number, { id: number; name: string; color: string; createdAt: Date }[]> = {};
  let subtaskCountMap: Record<number, { total: number; completed: number }> = {};

  if (taskIds.length > 0) {
    const tagRows = await db
      .select({ taskId: taskTagsTable.taskId, id: tagsTable.id, name: tagsTable.name, color: tagsTable.color, createdAt: tagsTable.createdAt })
      .from(taskTagsTable)
      .innerJoin(tagsTable, eq(taskTagsTable.tagId, tagsTable.id))
      .where(sql`${taskTagsTable.taskId} = ANY(ARRAY[${sql.join(taskIds.map(id => sql`${id}`), sql`, `)}]::int[])`);
    for (const row of tagRows) {
      if (!taskTagMap[row.taskId]) taskTagMap[row.taskId] = [];
      taskTagMap[row.taskId].push({ id: row.id, name: row.name, color: row.color, createdAt: row.createdAt });
    }

    const subtaskRows = await db
      .select({ taskId: subtasksTable.taskId, completed: subtasksTable.completed })
      .from(subtasksTable)
      .where(sql`${subtasksTable.taskId} = ANY(ARRAY[${sql.join(taskIds.map(id => sql`${id}`), sql`, `)}]::int[])`);
    for (const row of subtaskRows) {
      if (!subtaskCountMap[row.taskId]) subtaskCountMap[row.taskId] = { total: 0, completed: 0 };
      subtaskCountMap[row.taskId].total++;
      if (row.completed) subtaskCountMap[row.taskId].completed++;
    }
  }

  res.json(tasks.map((t) => ({
    ...t,
    tags: taskTagMap[t.id] ?? [],
    subtaskCount: subtaskCountMap[t.id]?.total ?? 0,
    completedSubtaskCount: subtaskCountMap[t.id]?.completed ?? 0,
  })));
});

export default router;
