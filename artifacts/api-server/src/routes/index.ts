import { Router, type IRouter } from "express";
import healthRouter from "./health";
import boardsRouter from "./boards";
import categoriesRouter from "./categories";
import tasksRouter from "./tasks";
import subtasksRouter from "./subtasks";
import tagsRouter from "./tags";
import statsRouter from "./stats";

const router: IRouter = Router();

router.use(healthRouter);
router.use(boardsRouter);
router.use(categoriesRouter);
router.use(tasksRouter);
router.use(subtasksRouter);
router.use(tagsRouter);
router.use(statsRouter);

export default router;
