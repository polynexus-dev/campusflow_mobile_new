import httpClient from "@services/api/httpClient";
import type { Exam, ExamResult } from "../types";

export const examsApi = {
  getExams: async (params?: { department?: number; status?: string; exam_type?: number }): Promise<Exam[]> => {
    const response = await httpClient.get("/exams/", { params });
    return response.data;
  },

  getExamDetails: async (id: number | string) => {
    const response = await httpClient.get(`/exams/${id}/`);
    return response.data;
  },

  // The backend scopes this to the logged-in student's own results.
  getMyResults: async (): Promise<ExamResult[]> => {
    const response = await httpClient.get("api/exam-results/");
    const data = response.data;
    return Array.isArray(data) ? data : data?.results || [];
  },
};
