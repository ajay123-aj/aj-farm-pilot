"use client";

import { createContext, useContext } from "react";

/** The board the dashboard is showing (its BOARD_ID). Set once in Dashboard. */
export const BoardContext = createContext<string>("");

/** Builds this board's API URLs: api("/wifi") -> "/api/boards/<boardId>/wifi". */
export function useBoardApi() {
  const boardId = useContext(BoardContext);
  return (path: string) => `/api/boards/${encodeURIComponent(boardId)}${path}`;
}
