import { useMutation, useQueryClient } from "@tanstack/react-query"
import { toast } from "sonner"

import {
  dismissErrors,
  releaseAllHeld,
  releaseHeldTask,
  retryErroredWorkpiece,
  undismissErrors,
  type ApiStateLineEntry,
  type ApiStateResponse,
} from "./api"
import {
  API_STATE_QUERY_KEY,
  lineKanbanQueryKey,
  lineQueryKey,
  workpieceQueryKey,
} from "./query"

type ErrorMutationVariables = { lineName: string; fileNames: string[] }
type FileMutationVariables = { lineName: string; fileName: string }
type MutationContext = { previousState?: ApiStateResponse }

export function getItemFileName(value: unknown): string | undefined {
  if (!value || typeof value !== "object") return undefined
  const fileName = (value as Record<string, unknown>).fileName
  return typeof fileName === "string" ? fileName : undefined
}

function withDismissedAt(value: unknown, dismissedAt: string): unknown {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value
  const record = value as Record<string, unknown>
  return {
    ...record,
    dismissed_at:
      typeof record.dismissed_at === "string" && record.dismissed_at
        ? record.dismissed_at
        : dismissedAt,
  }
}

function recalculateLine(line: ApiStateLineEntry): ApiStateLineEntry {
  if (!line.state) return line
  const activeFileNames = new Set(line.state.errors.map(getItemFileName).filter(Boolean))
  return {
    ...line,
    state: {
      ...line.state,
      lineQueue: {
        ...line.state.lineQueue,
        errorActive: line.state.errors.length,
        error: line.state.errors.length + line.state.errorsDismissed.length,
      },
      errors_meta: line.state.errors_meta
        ? {
            ...line.state.errors_meta,
            total_active: line.state.errors.length,
            in_banner: Math.min(line.state.errors_meta.in_banner, line.state.errors.length),
          }
        : undefined,
      banner_errors: line.state.banner_errors?.filter((item) =>
        activeFileNames.has(getItemFileName(item)),
      ),
    },
  }
}

function recalculateTotals(state: ApiStateResponse): ApiStateResponse {
  return {
    ...state,
    totals: {
      ...state.totals,
      totalErrors: state.lines.reduce(
        (sum, line) => sum + (line.state?.lineQueue.errorActive ?? 0),
        0,
      ),
    },
  }
}

export function optimisticallyDismissErrors(
  state: ApiStateResponse,
  lineName: string,
  fileNames: string[],
  nowIso = new Date().toISOString(),
): ApiStateResponse {
  const selected = new Set(fileNames)
  const lines = state.lines.map((line) => {
    if (line.name !== lineName || !line.state) return line
    const moved: unknown[] = []
    const errors = line.state.errors.filter((item) => {
      const fileName = getItemFileName(item)
      if (!fileName || !selected.has(fileName)) return true
      moved.push(withDismissedAt(item, nowIso))
      return false
    })
    if (moved.length === 0) return line
    return recalculateLine({
      ...line,
      state: {
        ...line.state,
        errors,
        errorsDismissed: [...moved, ...line.state.errorsDismissed],
      },
    })
  })
  return recalculateTotals({ ...state, lines })
}

export function optimisticallyUndismissErrors(
  state: ApiStateResponse,
  lineName: string,
  fileNames: string[],
): ApiStateResponse {
  const selected = new Set(fileNames)
  const lines = state.lines.map((line) => {
    if (line.name !== lineName || !line.state) return line
    const moved: unknown[] = []
    const errorsDismissed = line.state.errorsDismissed.filter((item) => {
      const fileName = getItemFileName(item)
      if (!fileName || !selected.has(fileName)) return true
      moved.push(item)
      return false
    })
    if (moved.length === 0) return line
    return recalculateLine({
      ...line,
      state: {
        ...line.state,
        errors: [...moved, ...line.state.errors],
        errorsDismissed,
      },
    })
  })
  return recalculateTotals({ ...state, lines })
}

function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback
}

function releaseErrors(errors: Array<{ file?: string; error: string } | string>): string {
  return errors.map((item) => typeof item === "string" ? item : item.error).join("; ")
}

function invalidateLine(
  queryClient: ReturnType<typeof useQueryClient>,
  lineName: string,
  fileName?: string,
) {
  void queryClient.invalidateQueries({ queryKey: API_STATE_QUERY_KEY })
  void queryClient.invalidateQueries({ queryKey: lineQueryKey(lineName) })
  void queryClient.invalidateQueries({ queryKey: lineKanbanQueryKey(lineName) })
  if (fileName) {
    void queryClient.invalidateQueries({ queryKey: workpieceQueryKey(lineName, fileName) })
  }
}

export function useDismissErrors() {
  const queryClient = useQueryClient()
  return useMutation<unknown, Error, ErrorMutationVariables, MutationContext>({
    mutationFn: ({ lineName, fileNames }) => dismissErrors(lineName, fileNames),
    onMutate: async ({ lineName, fileNames }) => {
      await queryClient.cancelQueries({ queryKey: API_STATE_QUERY_KEY })
      const previousState = queryClient.getQueryData<ApiStateResponse>(API_STATE_QUERY_KEY)
      if (previousState) {
        queryClient.setQueryData(
          API_STATE_QUERY_KEY,
          optimisticallyDismissErrors(previousState, lineName, fileNames),
        )
      }
      return { previousState }
    },
    onSuccess: (_data, { fileNames }) => toast.success(`Dismissed ${fileNames.length} error(s)`),
    onError: (error, _variables, context) => {
      if (context?.previousState) queryClient.setQueryData(API_STATE_QUERY_KEY, context.previousState)
      toast.error(errorMessage(error, "Failed to dismiss errors"))
    },
    onSettled: (_data, _error, { lineName, fileNames }) =>
      invalidateLine(queryClient, lineName, fileNames[0]),
  })
}

export function useUndismissErrors() {
  const queryClient = useQueryClient()
  return useMutation<unknown, Error, ErrorMutationVariables, MutationContext>({
    mutationFn: ({ lineName, fileNames }) => undismissErrors(lineName, fileNames),
    onMutate: async ({ lineName, fileNames }) => {
      await queryClient.cancelQueries({ queryKey: API_STATE_QUERY_KEY })
      const previousState = queryClient.getQueryData<ApiStateResponse>(API_STATE_QUERY_KEY)
      if (previousState) {
        queryClient.setQueryData(
          API_STATE_QUERY_KEY,
          optimisticallyUndismissErrors(previousState, lineName, fileNames),
        )
      }
      return { previousState }
    },
    onSuccess: (_data, { fileNames }) => toast.success(`Restored ${fileNames.length} error(s)`),
    onError: (error, _variables, context) => {
      if (context?.previousState) queryClient.setQueryData(API_STATE_QUERY_KEY, context.previousState)
      toast.error(errorMessage(error, "Failed to restore errors"))
    },
    onSettled: (_data, _error, { lineName, fileNames }) =>
      invalidateLine(queryClient, lineName, fileNames[0]),
  })
}

export function useRetryWorkpiece() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ lineName, fileName }: FileMutationVariables) =>
      retryErroredWorkpiece(lineName, fileName),
    onSuccess: (data) => toast.success(`Queued for retry: ${data.newId}`),
    onError: (error) => toast.error(errorMessage(error, "Failed to retry workpiece")),
    onSettled: (_data, _error, { lineName, fileName }) =>
      invalidateLine(queryClient, lineName, fileName),
  })
}

export function useReleaseHeld() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ lineName, fileName }: FileMutationVariables) =>
      releaseHeldTask(lineName, fileName),
    onSuccess: (data, { fileName }) => {
      if (data.errors.length > 0) toast.error(`Release failed: ${releaseErrors(data.errors)}`)
      else if (data.released.includes(fileName)) toast.success(`Released ${fileName}`)
      else toast.error(`Release failed: ${fileName} was not released`)
    },
    onError: (error) => toast.error(errorMessage(error, "Failed to release held task")),
    onSettled: (_data, _error, { lineName, fileName }) =>
      invalidateLine(queryClient, lineName, fileName),
  })
}

export function useReleaseAllHeld() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ lineName }: { lineName: string }) => releaseAllHeld(lineName),
    onSuccess: (data) => {
      if (data.errors.length > 0) toast.error(`Release all failed: ${releaseErrors(data.errors)}`)
      else toast.success(`Released ${data.released.length} held task(s)`)
    },
    onError: (error) => toast.error(errorMessage(error, "Failed to release held tasks")),
    onSettled: (_data, _error, { lineName }) => invalidateLine(queryClient, lineName),
  })
}
