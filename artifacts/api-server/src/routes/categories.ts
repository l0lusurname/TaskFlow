import { Router, type IRouter } from "express";
import { eq, and } from "drizzle-orm";
import { db, categoriesTable, tasksTable } from "@workspace/db";
import {
  ListCategoriesParams,
  CreateCategoryParams,
  CreateCategoryBody,
  UpdateCategoryParams,
  UpdateCategoryBody,
  DeleteCategoryParams,
  ReorderCategoriesParams,
  ReorderCategoriesBody,
} from "@workspace/api-zod";

const router: IRouter = Router();

// GET /boards/:boardId/categories
router.get("/boards/:boardId/categories", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.boardId) ? req.params.boardId[0] : req.params.boardId;
  const params = ListCategoriesParams.safeParse({ boardId: parseInt(raw, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const categories = await db
    .select()
    .from(categoriesTable)
    .where(eq(categoriesTable.boardId, params.data.boardId))
    .orderBy(categoriesTable.position);

  res.json(categories);
});

// POST /boards/:boardId/categories
router.post("/boards/:boardId/categories", async (req, res): Promise<void> => {
  const rawBoardId = Array.isArray(req.params.boardId) ? req.params.boardId[0] : req.params.boardId;
  const params = CreateCategoryParams.safeParse({ boardId: parseInt(rawBoardId, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = CreateCategoryBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  // Find max position
  const existing = await db
    .select({ position: categoriesTable.position })
    .from(categoriesTable)
    .where(eq(categoriesTable.boardId, params.data.boardId))
    .orderBy(categoriesTable.position);

  const maxPosition = existing.length > 0 ? Math.max(...existing.map((c) => c.position)) + 1 : 0;

  const [category] = await db
    .insert(categoriesTable)
    .values({
      boardId: params.data.boardId,
      name: parsed.data.name,
      color: parsed.data.color ?? "#6366f1",
      position: maxPosition,
    })
    .returning();

  res.status(201).json(category);
});

// PATCH /boards/:boardId/categories/reorder
router.patch("/boards/:boardId/categories/reorder", async (req, res): Promise<void> => {
  const rawBoardId = Array.isArray(req.params.boardId) ? req.params.boardId[0] : req.params.boardId;
  const params = ReorderCategoriesParams.safeParse({ boardId: parseInt(rawBoardId, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = ReorderCategoriesBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const updates = parsed.data.orderedIds.map((id, index) =>
    db.update(categoriesTable).set({ position: index }).where(eq(categoriesTable.id, id)).returning()
  );

  await Promise.all(updates);

  const categories = await db
    .select()
    .from(categoriesTable)
    .where(eq(categoriesTable.boardId, params.data.boardId))
    .orderBy(categoriesTable.position);

  res.json(categories);
});

// PATCH /boards/:boardId/categories/:id
router.patch("/boards/:boardId/categories/:id", async (req, res): Promise<void> => {
  const rawBoardId = Array.isArray(req.params.boardId) ? req.params.boardId[0] : req.params.boardId;
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = UpdateCategoryParams.safeParse({
    boardId: parseInt(rawBoardId, 10),
    id: parseInt(rawId, 10),
  });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }
  const parsed = UpdateCategoryBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [category] = await db
    .update(categoriesTable)
    .set(parsed.data)
    .where(and(eq(categoriesTable.id, params.data.id), eq(categoriesTable.boardId, params.data.boardId)))
    .returning();

  if (!category) {
    res.status(404).json({ error: "Category not found" });
    return;
  }

  res.json(category);
});

// DELETE /boards/:boardId/categories/:id
router.delete("/boards/:boardId/categories/:id", async (req, res): Promise<void> => {
  const rawBoardId = Array.isArray(req.params.boardId) ? req.params.boardId[0] : req.params.boardId;
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = DeleteCategoryParams.safeParse({
    boardId: parseInt(rawBoardId, 10),
    id: parseInt(rawId, 10),
  });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [category] = await db
    .delete(categoriesTable)
    .where(and(eq(categoriesTable.id, params.data.id), eq(categoriesTable.boardId, params.data.boardId)))
    .returning();

  if (!category) {
    res.status(404).json({ error: "Category not found" });
    return;
  }

  res.sendStatus(204);
});

export default router;
