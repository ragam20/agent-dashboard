export type ApiResponse<T> =
  | { success: true; data: T; timestamp: string }
  | {
      success: false;
      errorInfo: {
        code: string;
        message: string;
        details: { field: string; messages: string[] }[];
      };
      timestamp: string;
    };
