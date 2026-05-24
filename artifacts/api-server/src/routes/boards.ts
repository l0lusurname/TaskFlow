import { Router, type IRouter } from "express";
import { eq, sql, desc, and } from "drizzle-orm";
import { db, boardsTable, categoriesTable, tasksTable, subtasksTable, taskTagsTable, tagsTable } from "@workspace/db";
import {
  CreateBoardBody,
  UpdateBoardBody,
  UpdateBoardParams,
  DeleteBoardParams,
  GetBoardParams,
  GetBoardSummaryParams,
  ExportBoardParams,
  ImportBoardBody,
} from "@workspace/api-zod";
import { logger } from "../lib/logger";

const router: IRouter = Router();

// GET /boards
router.get("/boards", async (req, res): Promise<void> => {
  const boards = await db.select().from(boardsTable).orderBy(desc(boardsTable.updatedAt));
  res.json(boards);
});

// POST /boards
router.post("/boards", async (req, res): Promise<void> => {
  const parsed = CreateBoardBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [board] = await db
    .insert(boardsTable)
    .values({
      title: parsed.data.title,
      description: parsed.data.description ?? null,
      icon: parsed.data.icon ?? "📋",
      color: parsed.data.color ?? "#6366f1",
    })
    .returning();

  // Create default columns
  await db.insert(categoriesTable).values([
    { boardId: board.id, name: "Ideas", color: "#8b5cf6", position: 0 },
    { boardId: board.id, name: "Todo", color: "#6366f1", position: 1 },
    { boardId: board.id, name: "In Progress", color: "#3b82f6", position: 2 },
    { boardId: board.id, name: "Done", color: "#10b981", position: 3 },
  ]);

  res.status(201).json(board);
});

// GET /boards/:id
router.get("/boards/:id", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = GetBoardParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [board] = await db.select().from(boardsTable).where(eq(boardsTable.id, params.data.id));
  if (!board) {
    res.status(404).json({ error: "Board not found" });
    return;
  }

  const categories = await db
    .select()
    .from(categoriesTable)
    .where(eq(categoriesTable.boardId, board.id))
    .orderBy(categoriesTable.position);

  const tasks = await db
    .select({
      id: tasksTable.id,
      categoryId: tasksTable.categoryId,
      boardId: tasksTable.boardId,
      title: tasksTable.title,
      description: tasksTable.description,
      notes: tasksTable.notes,
      priority: tasksTable.priority,
      status: tasksTable.status,
      position: tasksTable.position,
      dueDate: tasksTable.dueDate,
      estimatedMinutes: tasksTable.estimatedMinutes,
      archived: tasksTable.archived,
      createdAt: tasksTable.createdAt,
      updatedAt: tasksTable.updatedAt,
    })
    .from(tasksTable)
    .where(and(eq(tasksTable.boardId, board.id), eq(tasksTable.archived, false)))
    .orderBy(tasksTable.position);

  // Fetch tags and subtask counts for all tasks
  const taskIds = tasks.map((t) => t.id);
  let taskTagMap: Record<number, { id: number; name: string; color: string; createdAt: Date }[]> = {};
  let subtaskCountMap: Record<number, { total: number; completed: number }> = {};

  if (taskIds.length > 0) {
    const taskTagRows = await db
      .select({ taskId: taskTagsTable.taskId, tagId: tagsTable.id, tagName: tagsTable.name, tagColor: tagsTable.color, tagCreatedAt: tagsTable.createdAt })
      .from(taskTagsTable)
      .innerJoin(tagsTable, eq(taskTagsTable.tagId, tagsTable.id))
      .where(sql`${taskTagsTable.taskId} = ANY(ARRAY[${sql.join(taskIds.map(id => sql`${id}`), sql`, `)}]::int[])`);

    for (const row of taskTagRows) {
      if (!taskTagMap[row.taskId]) taskTagMap[row.taskId] = [];
      taskTagMap[row.taskId].push({ id: row.tagId, name: row.tagName, color: row.tagColor, createdAt: row.tagCreatedAt });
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

  const enrichedTasks = tasks.map((t) => ({
    ...t,
    tags: taskTagMap[t.id] ?? [],
    subtaskCount: subtaskCountMap[t.id]?.total ?? 0,
    completedSubtaskCount: subtaskCountMap[t.id]?.completed ?? 0,
  }));

  const categoriesWithTasks = categories.map((cat) => ({
    ...cat,
    tasks: enrichedTasks.filter((t) => t.categoryId === cat.id),
  }));

  res.json({ ...board, categories: categoriesWithTasks });
});

// PATCH /boards/:id
router.patch("/boards/:id", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = UpdateBoardParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = UpdateBoardBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [board] = await db
    .update(boardsTable)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(eq(boardsTable.id, params.data.id))
    .returning();

  if (!board) {
    res.status(404).json({ error: "Board not found" });
    return;
  }

  res.json(board);
});

// DELETE /boards/:id
router.delete("/boards/:id", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = DeleteBoardParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [board] = await db.delete(boardsTable).where(eq(boardsTable.id, params.data.id)).returning();
  if (!board) {
    res.status(404).json({ error: "Board not found" });
    return;
  }

  res.sendStatus(204);
});

// GET /boards/:id/summary
router.get("/boards/:id/summary", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = GetBoardSummaryParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [board] = await db.select().from(boardsTable).where(eq(boardsTable.id, params.data.id));
  if (!board) {
    res.status(404).json({ error: "Board not found" });
    return;
  }

  const categories = await db
    .select()
    .from(categoriesTable)
    .where(eq(categoriesTable.boardId, params.data.id))
    .orderBy(categoriesTable.position);

  const tasks = await db
    .select({ categoryId: tasksTable.categoryId, status: tasksTable.status })
    .from(tasksTable)
    .where(and(eq(tasksTable.boardId, params.data.id), eq(tasksTable.archived, false)));

  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => t.status === "done").length;
  const completionRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) / 100 : 0;

  const categoryBreakdown = categories.map((cat) => ({
    categoryId: cat.id,
    name: cat.name,
    color: cat.color,
    taskCount: tasks.filter((t) => t.categoryId === cat.id).length,
  }));

  res.json({ boardId: params.data.id, totalTasks, completedTasks, completionRate, categoryBreakdown });
});

// GET /boards/:id/export
router.get("/boards/:id/export", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = ExportBoardParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [board] = await db.select().from(boardsTable).where(eq(boardsTable.id, params.data.id));
  if (!board) {
    res.status(404).json({ error: "Board not found" });
    return;
  }

  const categories = await db
    .select()
    .from(categoriesTable)
    .where(eq(categoriesTable.boardId, board.id))
    .orderBy(categoriesTable.position);

  const tasks = await db
    .select()
    .from(tasksTable)
    .where(eq(tasksTable.boardId, board.id))
    .orderBy(tasksTable.position);

  const subtasks = await db.select().from(subtasksTable);

  const exportData = {
    board: {
      title: board.title,
      description: board.description,
      icon: board.icon,
      color: board.color,
      categories: categories.map((cat) => ({
        name: cat.name,
        color: cat.color,
        tasks: tasks
          .filter((t) => t.categoryId === cat.id)
          .map((t) => ({
            title: t.title,
            description: t.description,
            notes: t.notes,
            priority: t.priority,
            status: t.status,
            dueDate: t.dueDate,
            estimatedMinutes: t.estimatedMinutes,
            subtasks: subtasks
              .filter((s) => s.taskId === t.id)
              .map((s) => ({ title: s.title, completed: s.completed })),
          })),
      })),
    },
  };

  res.json(exportData);
});

// POST /boards/import
router.post("/boards/import", async (req, res): Promise<void> => {
  const parsed = ImportBoardBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { board: importData } = parsed.data;

  try {
    const [newBoard] = await db
      .insert(boardsTable)
      .values({
        title: (importData as any).title ?? "Imported Board",
        description: (importData as any).description ?? null,
        icon: (importData as any).icon ?? "📋",
        color: (importData as any).color ?? "#6366f1",
      })
      .returning();

    const rawCategories = (importData as any).categories ?? [];
    for (let ci = 0; ci < rawCategories.length; ci++) {
      const rawCat = rawCategories[ci];
      const [cat] = await db
        .insert(categoriesTable)
        .values({ boardId: newBoard.id, name: rawCat.name ?? "Column", color: rawCat.color ?? "#6366f1", position: ci })
        .returning();

      const rawTasks = rawCat.tasks ?? [];
      for (let ti = 0; ti < rawTasks.length; ti++) {
        const rawTask = rawTasks[ti];
        const [task] = await db
          .insert(tasksTable)
          .values({
            categoryId: cat.id,
            boardId: newBoard.id,
            title: rawTask.title ?? "Untitled Task",
            description: rawTask.description ?? null,
            notes: rawTask.notes ?? null,
            priority: ["low", "medium", "high", "urgent"].includes(rawTask.priority) ? rawTask.priority : "medium",
            status: ["todo", "in_progress", "in_review", "done"].includes(rawTask.status) ? rawTask.status : "todo",
            position: ti,
          })
          .returning();

        const rawSubtasks = rawTask.subtasks ?? [];
        for (let si = 0; si < rawSubtasks.length; si++) {
          const rawSub = rawSubtasks[si];
          const subTitle = typeof rawSub === "string" ? rawSub : rawSub.title ?? "Subtask";
          await db.insert(subtasksTable).values({
            taskId: task.id,
            title: subTitle,
            completed: typeof rawSub === "object" ? rawSub.completed ?? false : false,
            position: si,
          });
        }
      }
    }

    res.status(201).json(newBoard);
  } catch (err) {
    req.log.error({ err }, "Import failed");
    res.status(400).json({ error: "Import failed. Please check your JSON structure." });
  }
});

export default router;
