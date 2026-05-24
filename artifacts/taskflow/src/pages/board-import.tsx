import { useState } from "react";
import { useParams, useLocation } from "wouter";
import { useImportBoard } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useQueryClient } from "@tanstack/react-query";
import { Upload, FileJson, AlertCircle } from "lucide-react";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";

export default function BoardImport() {
  const { id } = useParams();
  const [, setLocation] = useLocation();
  const importBoard = useImportBoard();
  const queryClient = useQueryClient();
  
  const [jsonStr, setJsonStr] = useState("");
  const [mode, setMode] = useState<"merge" | "replace">("merge");
  const [error, setError] = useState("");

  const handleImport = () => {
    try {
      const parsed = JSON.parse(jsonStr);
      setError("");
      
      // Basic validation
      if (!parsed || typeof parsed !== 'object') {
        throw new Error("Invalid JSON structure");
      }

      // If it's a direct array, wrap it or something? The API expects a specific BoardImport format
      // According to schemas: BoardImport = { board: BoardImportBoard, mode?: BoardImportMode }
      // We assume the user pasted a BoardImportBoard
      const payloadBoard = parsed.board ? parsed.board : parsed;

      importBoard.mutate({ 
        data: { board: payloadBoard, mode } 
      }, {
        onSuccess: (newBoard) => {
          queryClient.invalidateQueries({ queryKey: ["/api/boards"] });
          setLocation(`/boards/${newBoard.id}`);
        },
        onError: (err: any) => {
          setError(err.message || "Failed to import board");
        }
      });
    } catch (e: any) {
      setError(e.message || "Invalid JSON");
    }
  };

  const handleFileDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file && file.type === "application/json") {
      const reader = new FileReader();
      reader.onload = (e) => setJsonStr(e.target?.result as string);
      reader.readAsText(file);
    }
  };

  return (
    <div className="p-6 md:p-10 max-w-4xl mx-auto w-full">
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight mb-2">Import Board</h1>
        <p className="text-muted-foreground">Import tasks and categories from a JSON file</p>
      </div>

      <div className="grid gap-6">
        <Card>
          <CardHeader>
            <CardTitle>JSON Data</CardTitle>
            <CardDescription>Paste your board JSON export here or drag & drop a file.</CardDescription>
          </CardHeader>
          <CardContent>
            <div 
              className="mb-4 relative group"
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleFileDrop}
            >
              <Textarea 
                value={jsonStr}
                onChange={(e) => setJsonStr(e.target.value)}
                placeholder='{\n  "title": "My Board",\n  "categories": [\n    ...\n  ]\n}'
                className="font-mono text-sm min-h-[300px]"
              />
              {!jsonStr && (
                <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center text-muted-foreground">
                  <FileJson className="w-12 h-12 mb-2 opacity-50" />
                  <p>Drag & drop a .json file here</p>
                </div>
              )}
            </div>

            {error && (
              <div className="mb-4 p-3 bg-destructive/10 text-destructive text-sm rounded-md flex items-center gap-2">
                <AlertCircle className="w-4 h-4" />
                {error}
              </div>
            )}

            <div className="mb-6">
              <Label className="mb-3 block text-base">Import Mode</Label>
              <RadioGroup value={mode} onValueChange={(val: any) => setMode(val)} className="flex gap-4">
                <div className="flex items-center space-x-2 border p-3 rounded-lg flex-1 cursor-pointer hover:border-primary transition-colors">
                  <RadioGroupItem value="merge" id="r-merge" />
                  <Label htmlFor="r-merge" className="cursor-pointer font-normal flex-1">
                    <div className="font-medium">Merge</div>
                    <div className="text-xs text-muted-foreground mt-0.5">Add to existing categories</div>
                  </Label>
                </div>
                <div className="flex items-center space-x-2 border p-3 rounded-lg flex-1 cursor-pointer hover:border-primary transition-colors">
                  <RadioGroupItem value="replace" id="r-replace" />
                  <Label htmlFor="r-replace" className="cursor-pointer font-normal flex-1">
                    <div className="font-medium">Replace</div>
                    <div className="text-xs text-muted-foreground mt-0.5">Overwrite existing board</div>
                  </Label>
                </div>
              </RadioGroup>
            </div>

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setLocation(`/boards/${id}`)}>Cancel</Button>
              <Button onClick={handleImport} disabled={!jsonStr.trim() || importBoard.isPending}>
                <Upload className="w-4 h-4 mr-2" />
                Import Board
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}