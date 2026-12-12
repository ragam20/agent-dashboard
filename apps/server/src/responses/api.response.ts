export interface ValidationError {
  field: string;
  messages: string[];
}

export interface ErrorInfo {
  code: string;
  message: string;
  details: ValidationError[];
}

export interface SuccessResponse<T> {
  success: true;
  data: T;
  timestamp: string;
}

export interface ErrorResponse {
  success: false;
  errorInfo: ErrorInfo;
  timestamp: string;
  stack?: string;
}

export type ApiResponse<T> = SuccessResponse<T> | ErrorResponse;

export function successResponse<T>(data: T): SuccessResponse<T> {
  return { success: true, data, timestamp: new Date().toISOString() };
}

export function errorResponse(errorInfo: ErrorInfo): ErrorResponse {
  return { success: false, errorInfo, timestamp: new Date().toISOString() };
}
