import { useGetBoard, getGetBoardQueryKey, useCreateTask, useMoveTask, useReorderTasks, useReorderCategories, useCreateCategory, useUpdateBoard, useDeleteBoard, useUpdateCategory, useDeleteCategory, useGetBoardSummary, getGetBoardSummaryQueryKey } from "@workspace/api-client-react";
import { useParams, Link, useLocation } from "wouter";
import { DragDropContext, Droppable, Draggable, DropResult } from "@hello-pangea/dnd";
import { useState, useRef, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus, MoreHorizontal, Download, Upload, Trash, Settings, PieChart } from "lucide-react";
import { TaskDetailSheet } from "@/components/task-detail-sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

export default function BoardView() {
  const { id } = useParams();
  const boardId = parseInt(id || "0", 10);
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();
  
  const { data: board, isLoading } = useGetBoard(boardId, { 
    query: { enabled: !!boardId, queryKey: getGetBoardQueryKey(boardId) } 
  });

  const { data: summary } = useGetBoardSummary(boardId, {
    query: { enabled: !!boardId, queryKey: getGetBoardSummaryQueryKey(boardId) }
  });
  
  const moveTask = useMoveTask();
  const reorderTasks = useReorderTasks();
  const createCategory = useCreateCategory();
  const updateCategory = useUpdateCategory();
  const deleteCategory = useDeleteCategory();
  const createTask = useCreateTask();
  const deleteBoard = useDeleteBoard();

  const [selectedTaskId, setSelectedTaskId] = useState<number | null>(null);
  const [addingTaskToCat, setAddingTaskToCat] = useState<number | null>(null);
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [showSummary, setShowSummary] = useState(false);

  // Drag-to-pan
  const scrollRef = useRef<HTMLDivElement>(null);
  const isPanning = useRef(false);
  const panStart = useRef({ x: 0, scrollLeft: 0 });
  const [panning, setPanning] = useState(false);

  const onPanMouseDown = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    // Only pan when clicking the background — not interactive children
    if (target.closest('button, input, textarea, [role="button"], [data-rfd-draggable-id]')) return;
    if (!scrollRef.current) return;
    isPanning.current = true;
    setPanning(true);
    panStart.current = { x: e.clientX, scrollLeft: scrollRef.current.scrollLeft };
    e.preventDefault();
  }, []);

  const onPanMouseMove = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    if (!isPanning.current || !scrollRef.current) return;
    const dx = e.clientX - panStart.current.x;
    scrollRef.current.scrollLeft = panStart.current.scrollLeft - dx;
  }, []);

  const stopPan = useCallback(() => {
    isPanning.current = false;
    setPanning(false);
  }, []);

  const onDragEnd = (result: DropResult) => {
    if (!result.destination || !board) return;

    const sourceCatId = parseInt(result.source.droppableId);
    const destCatId = parseInt(result.destination.droppableId);
    const taskId = parseInt(result.draggableId);

    if (sourceCatId === destCatId && result.source.index === result.destination.index) return;

    if (sourceCatId === destCatId) {
      // Reorder in same column
      const category = board.categories.find(c => c.id === sourceCatId);
      if (!category) return;
      
      const newTasks = Array.from(category.tasks);
      const [moved] = newTasks.splice(result.source.index, 1);
      newTasks.splice(result.destination.index, 0, moved);
      
      // Optimistic update
      queryClient.setQueryData(getGetBoardQueryKey(boardId), (old: any) => {
        if (!old) return old;
        return {
          ...old,
          categories: old.categories.map((c: any) => 
            c.id === sourceCatId ? { ...c, tasks: newTasks } : c
          )
        };
      });

      reorderTasks.mutate({ data: { orderedIds: newTasks.map(t => t.id) } });
    } else {
      // Move to different column
      const sourceCat = board.categories.find(c => c.id === sourceCatId);
      const destCat = board.categories.find(c => c.id === destCatId);
      if (!sourceCat || !destCat) return;

      const sourceTasks = Array.from(sourceCat.tasks);
      const destTasks = Array.from(destCat.tasks);
      
      const [moved] = sourceTasks.splice(result.source.index, 1);
      destTasks.splice(result.destination.index, 0, moved);

      // Optimistic
      queryClient.setQueryData(getGetBoardQueryKey(boardId), (old: any) => {
        if (!old) return old;
        return {
          ...old,
          categories: old.categories.map((c: any) => {
            if (c.id === sourceCatId) return { ...c, tasks: sourceTasks };
            if (c.id === destCatId) return { ...c, tasks: destTasks };
            return c;
          })
        };
      });

      moveTask.mutate({ 
        id: taskId, 
        data: { categoryId: destCatId, position: result.destination.index } 
      });
    }
  };

  const handleCreateTask = (e: React.FormEvent, categoryId: number) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) return;
    
    createTask.mutate({ 
      categoryId, 
      data: { title: newTaskTitle, status: 'todo', priority: 'medium' } 
    }, {
      onSuccess: () => {
        setNewTaskTitle("");
        setAddingTaskToCat(null);
        queryClient.invalidateQueries({ queryKey: getGetBoardQueryKey(boardId) });
      }
    });
  };

  const handleDeleteBoard = () => {
    if (confirm("Are you sure you want to delete this board?")) {
      deleteBoard.mutate({ id: boardId }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: ["/api/boards"] });
          setLocation("/boards");
        }
      });
    }
  };

  const handleRenameCategory = (catId: number, oldName: string) => {
    const newName = prompt("Rename category:", oldName);
    if (newName && newName !== oldName) {
      updateCategory.mutate({ id: catId, data: { name: newName } }, {
        onSuccess: () => queryClient.invalidateQueries({ queryKey: getGetBoardQueryKey(boardId) })
      });
    }
  };

  const handleDeleteCategory = (catId: number) => {
    if (confirm("Are you sure you want to delete this category and all its tasks?")) {
      deleteCategory.mutate({ id: catId }, {
        onSuccess: () => queryClient.invalidateQueries({ queryKey: getGetBoardQueryKey(boardId) })
      });
    }
  };

  if (isLoading) return <div className="p-8"><Skeleton className="h-8 w-64 mb-8" /><div className="flex gap-4"><Skeleton className="w-72 h-96" /><Skeleton className="w-72 h-96" /></div></div>;
  if (!board) return <div className="p-8">Board not found</div>;

  return (
    <div className="flex flex-col h-full bg-muted/20">
      <div className="flex-none p-4 md:px-6 border-b flex items-center justify-between bg-card z-10 sticky top-0">
        <div className="flex items-center gap-3">
          <div className="w-4 h-4 rounded" style={{ backgroundColor: board.color }} />
          <h1 className="text-xl font-bold tracking-tight">{board.title}</h1>
        </div>
        <div className="flex items-center gap-2">
          <Dialog open={showSummary} onOpenChange={setShowSummary}>
            <DialogTrigger asChild>
              <Button variant="ghost" size="sm">
                <PieChart className="w-4 h-4 mr-2" />
                Summary
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Board Summary</DialogTitle>
              </DialogHeader>
              {summary ? (
                <div className="space-y-4 pt-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="p-4 border rounded bg-card text-center">
                      <div className="text-2xl font-bold">{summary.totalTasks}</div>
                      <div className="text-sm text-muted-foreground">Total Tasks</div>
                    </div>
                    <div className="p-4 border rounded bg-card text-center">
                      <div className="text-2xl font-bold text-green-600">{summary.completedTasks}</div>
                      <div className="text-sm text-muted-foreground">Completed</div>
                    </div>
                  </div>
                  <div>
                    <h4 className="font-semibold mb-2">Category Breakdown</h4>
                    <ul className="space-y-2">
                      {summary.categoryBreakdown.map(cat => (
                        <li key={cat.categoryId} className="flex justify-between items-center text-sm p-2 border rounded">
                          <span className="flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: cat.color }}></span>
                            {cat.name}
                          </span>
                          <span className="font-mono text-muted-foreground">{cat.taskCount}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              ) : (
                <div className="py-8 text-center text-muted-foreground">Loading summary...</div>
              )}
            </DialogContent>
          </Dialog>

          <Link href={`/boards/${boardId}/import`}>
            <Button variant="ghost" size="sm">
              <Upload className="w-4 h-4 md:mr-2" />
              <span className="hidden md:inline">Import</span>
            </Button>
          </Link>
          <Button variant="ghost" size="sm" onClick={() => {
            window.open(`/api/boards/${boardId}/export`, '_blank');
          }}>
            <Download className="w-4 h-4 md:mr-2" />
            <span className="hidden md:inline">Export</span>
          </Button>
          
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="w-8 h-8"><Settings className="w-4 h-4" /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={handleDeleteBoard} className="text-destructive focus:bg-destructive focus:text-destructive-foreground">
                <Trash className="w-4 h-4 mr-2" /> Delete Board
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div
        ref={scrollRef}
        className="flex-1 overflow-x-auto p-4 md:p-6 scrollbar-none"
        style={{ cursor: panning ? "grabbing" : "grab", scrollbarWidth: "none" }}
        onMouseDown={onPanMouseDown}
        onMouseMove={onPanMouseMove}
        onMouseUp={stopPan}
        onMouseLeave={stopPan}
      >
        <DragDropContext onDragEnd={onDragEnd}>
          <div className="flex gap-4 h-full items-start pb-4">
            {board.categories.map(category => (
              <div key={category.id} className="w-72 md:w-80 flex-shrink-0 flex flex-col max-h-full">
                <div className="flex items-center justify-between mb-3 px-1">
                  <h3 className="font-semibold text-sm tracking-tight flex items-center gap-2">
                    {category.name} 
                    <span className="text-muted-foreground font-normal text-xs">{category.tasks.length}</span>
                  </h3>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" className="h-6 w-6"><MoreHorizontal className="w-4 h-4" /></Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent>
                      <DropdownMenuItem onClick={() => handleRenameCategory(category.id, category.name)}>Rename</DropdownMenuItem>
                      <DropdownMenuItem onClick={() => handleDeleteCategory(category.id)} className="text-destructive">Delete</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
                
                <Droppable droppableId={category.id.toString()}>
                  {(provided, snapshot) => (
                    <div 
                      ref={provided.innerRef} 
                      {...provided.droppableProps}
                      className={`flex-1 overflow-y-auto rounded-lg transition-colors p-1.5 min-h-[150px] ${snapshot.isDraggingOver ? 'bg-black/5 dark:bg-white/5' : ''}`}
                    >
                      <div className="space-y-2">
                        {category.tasks.map((task, index) => (
                          <Draggable key={task.id} draggableId={task.id.toString()} index={index}>
                            {(provided, snapshot) => (
                              <div
                                ref={provided.innerRef}
                                {...provided.draggableProps}
                                {...provided.dragHandleProps}
                                onClick={() => setSelectedTaskId(task.id)}
                                className={`bg-card p-3 rounded-md border shadow-sm group hover:border-primary/50 hover:shadow transition-all cursor-grab active:cursor-grabbing select-none ${snapshot.isDragging ? 'shadow-lg ring-1 ring-primary scale-[1.02] rotate-1 z-50' : ''}`}
                              >
                                <h4 className="font-medium text-sm mb-2 leading-tight">{task.title}</h4>
                                {(task.priority || task.tags?.length || task.dueDate || task.subtaskCount! > 0) ? (
                                  <div className="flex flex-wrap items-center gap-2 mt-2">
                                    {task.priority && (
                                      <div className={`w-2 h-2 rounded-full ${
                                        task.priority === 'urgent' ? 'bg-red-500' :
                                        task.priority === 'high' ? 'bg-orange-500' :
                                        task.priority === 'medium' ? 'bg-blue-500' : 'bg-gray-500'
                                      }`} title={task.priority} />
                                    )}
                                    {task.subtaskCount! > 0 && (
                                      <span className="text-[10px] text-muted-foreground font-mono bg-muted px-1 rounded">
                                        {task.completedSubtaskCount}/{task.subtaskCount}
                                      </span>
                                    )}
                                  </div>
                                ) : null}
                              </div>
                            )}
                          </Draggable>
                        ))}
                        {provided.placeholder}
                        
                        {addingTaskToCat === category.id ? (
                          <form onSubmit={(e) => handleCreateTask(e, category.id)} className="mt-2 bg-card p-2 rounded-md border shadow-sm">
                            <Input 
                              autoFocus 
                              value={newTaskTitle} 
                              onChange={e => setNewTaskTitle(e.target.value)}
                              placeholder="Task title..."
                              className="mb-2 h-8 text-sm"
                            />
                            <div className="flex gap-2">
                              <Button type="submit" size="sm" className="flex-1 h-7 text-xs">Add</Button>
                              <Button type="button" variant="ghost" size="sm" className="h-7 text-xs" onClick={() => { setAddingTaskToCat(null); setNewTaskTitle(""); }}>Cancel</Button>
                            </div>
                          </form>
                        ) : (
                          <Button 
                            variant="ghost" 
                            className="w-full justify-start text-muted-foreground mt-2 h-8 text-xs hover:bg-black/5 dark:hover:bg-white/5" 
                            onClick={() => { setAddingTaskToCat(category.id); setNewTaskTitle(""); }}
                          >
                            <Plus className="w-3 h-3 mr-2" /> Add task
                          </Button>
                        )}
                      </div>
                    </div>
                  )}
                </Droppable>
              </div>
            ))}
            
            <div className="w-72 md:w-80 flex-shrink-0">
              <Button variant="ghost" className="w-full justify-start text-muted-foreground border border-dashed hover:bg-black/5 dark:hover:bg-white/5" onClick={() => {
                const name = prompt("Category name:");
                if (name) createCategory.mutate({ boardId, data: { name, color: "#cbd5e1" } }, {
                  onSuccess: () => queryClient.invalidateQueries({ queryKey: getGetBoardQueryKey(boardId) })
                });
              }}>
                <Plus className="w-4 h-4 mr-2" /> Add Column
              </Button>
            </div>
          </div>
        </DragDropContext>
      </div>

      <TaskDetailSheet 
        taskId={selectedTaskId} 
        open={selectedTaskId !== null} 
        onOpenChange={(open) => !open && setSelectedTaskId(null)} 
      />
    </div>
  );
}