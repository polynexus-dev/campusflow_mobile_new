import httpClient from "@services/api/httpClient";
import type { Book, BookIssue } from "../types";

const unwrapList = <T>(data: any): T[] =>
  Array.isArray(data) ? data : data?.results || data?.value || [];

export const libraryApi = {
  getBooks: async (): Promise<Book[]> => {
    const res = await httpClient.get("api/books/");
    return unwrapList<Book>(res.data);
  },

  getMyIssuedBooks: async (): Promise<BookIssue[]> => {
    const res = await httpClient.get("api/book-issues/");
    return unwrapList<BookIssue>(res.data);
  },

  /** Extends the due date by 14 days (max 2 renewals; not once overdue). */
  renewBook: async (issueId: number): Promise<BookIssue> => {
    const res = await httpClient.post(`api/book-issues/${issueId}/renew/`);
    return res.data;
  },
};
