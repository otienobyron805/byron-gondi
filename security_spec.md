# Security Specification for School Management System

## 1. Data Invariants
- A `Learner` must have a unique `admNo`.
- `ExamMark` must link to a valid `Exam` and `Learner`.
- `Activity` logs are immutable once created.
- Users can only read/write school data if they are authenticated and belong to the school system.
- Super Admin has full access. Teachers have restricted access.

## 2. The "Dirty Dozen" Payloads
1. **Unauthorized Write**: Create a user without being logged in.
2. **Identity Spoofing**: Update a user profile with a different `id` than the authenticated user (if users can edit themselves).
3. **Role Escalation**: A Teacher trying to update their own `role` to 'Admin'.
4. **Invalid Schema**: Adding a field `salary` to a `Learner` document.
5. **ID Poisoning**: Using a 2KB string as a `subjectId`.
6. **Orphaned Mark**: Creating an `ExamMark` with a non-existent `examId`.
7. **Bypassing Invariants**: Deleting a `Learner` who still has active `ExamMark` records (complex to enforce in rules alone, but can restrict delete).
8. **PII Leak**: A Student (if they had access) reading another student's `guardianPhone`.
9. **Bulk Scrape**: Querying all `users` without a specific filter.
10. **System Field Injection**: Setting `syncedAt` manually on a client write (if it should be server-only).
11. **Terminal State Break**: Editing an `ExamMark` after the `Exam` status is 'finalized'.
12. **Anonymous Access**: Any read/write from an unauthenticated user.

## 3. Test Runner
(Tests would go here in a real environment, but I will focus on the rules logic).
