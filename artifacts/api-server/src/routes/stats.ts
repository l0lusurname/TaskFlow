import { Router, type IRouter } from "express";
import { eq, and, lt, isNotNull, desc } from "drizzle-orm";
import { db, boardsTable, tasksTable } from "@workspace/db";

const router: IRouter = Router();

// GET /stats/dashboard
router.get("/stats/dashboard", async (_req, res): Promise<void> => {
  const boards = await db.select().from(boardsTable).orderBy(desc(boardsTable.updatedAt));
  const tasks = await db.select().from(tasksTable).where(eq(tasksTable.archived, false));

  const totalBoards = boards.length;
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => t.status === "done").length;

  const now = new Date();
  const overdueTasks = tasks.filter(
    (t) => t.dueDate !== null && t.dueDate !== undefined && new Date(t.dueDate) < now && t.status !== "done"
  ).length;

  const priorities = ["low", "medium", "high", "urgent"];
  const tasksByPriority = priorities.map((priority) => ({
    priority,
    count: tasks.filter((t) => t.priority === priority).length,
  }));

  res.json({
    totalBoards,
    totalTasks,
    completedTasks,
    overdueTasks,
    tasksByPriority,
    recentBoards: boards.slice(0, 5),
  });
});

export default router;
