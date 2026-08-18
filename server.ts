import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";
import { db } from "./src/db/index.ts";
import * as schema from "./src/db/schema.ts";
import { eq, sql } from "drizzle-orm";

// --- FILE-BACKED SERVER STORE FOR FALLBACK CROSS-CLIENT PERSISTENCE ---
const SERVER_STORE_FILE = path.join(process.cwd(), "data", "server_store.json");
let serverStore: Record<string, any> = {};

function loadServerStore() {
  try {
    const dataDir = path.join(process.cwd(), "data");
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    if (fs.existsSync(SERVER_STORE_FILE)) {
      const raw = fs.readFileSync(SERVER_STORE_FILE, "utf-8");
      serverStore = JSON.parse(raw);
    }
  } catch (err) {
    console.error("Failed to load serverStore from disk:", err);
  }
}

function persistServerStore() {
  try {
    const dataDir = path.join(process.cwd(), "data");
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    fs.writeFileSync(SERVER_STORE_FILE, JSON.stringify(serverStore, null, 2), "utf-8");
  } catch (err) {
    console.error("Failed to write serverStore to disk:", err);
  }
}

async function syncSQLToServerStore() {
  if (process.env.SQL_HOST && process.env.SQL_HOST.trim()) {
    try {
      const sqlUsers = await db.select().from(schema.dbUsers);
      if (sqlUsers && sqlUsers.length > 0) {
        serverStore.users = sqlUsers.map((u: any) => ({
          ...u,
          fullName: u.fullName || u.full_name || 'Unknown',
          staffNo: u.staffNo || u.staff_no || null,
          nationalId: u.nationalId || u.national_id || null,
          empDate: u.empDate || u.emp_date || null,
          designatedRole: u.designatedRole || u.designated_role || null,
          systemRole: u.systemRole || u.system_role || null,
          adminOverride: u.adminOverride !== undefined ? u.adminOverride : (u.admin_override || false),
          permissions: Array.isArray(u.permissions) ? u.permissions : []
        }));
      }

      const sqlLearners = await db.select().from(schema.dbLearners);
      if (sqlLearners && sqlLearners.length > 0) {
        serverStore.learners = sqlLearners;
      }

      const sqlGrades = await db.select().from(schema.dbGrades);
      if (sqlGrades && sqlGrades.length > 0) {
        serverStore.grades = sqlGrades;
      }

      const sqlSubjects = await db.select().from(schema.dbSubjects);
      if (sqlSubjects && sqlSubjects.length > 0) {
        serverStore.subjects = sqlSubjects;
      }

      const sqlGradingRules = await db.select().from(schema.dbGradingRules);
      if (sqlGradingRules && sqlGradingRules.length > 0) {
        serverStore.grading_rules = sqlGradingRules;
      }

      const sqlHolidays = await db.select().from(schema.dbHolidays);
      if (sqlHolidays && sqlHolidays.length > 0) {
        serverStore.holidays = sqlHolidays;
      }

      const sqlTerms = await db.select().from(schema.dbTerms);
      if (sqlTerms && sqlTerms.length > 0) {
        serverStore.terms = sqlTerms;
      }

      const sqlAttendance = await db.select().from(schema.dbAttendanceSheets);
      if (sqlAttendance && sqlAttendance.length > 0) {
        serverStore.attendance_sheets = sqlAttendance;
      }

      const sqlMessages = await db.select().from(schema.dbMessages);
      if (sqlMessages && sqlMessages.length > 0) {
        serverStore.messages = sqlMessages;
      }

      const sqlStaffAttendance = await db.select().from(schema.dbStaffAttendanceSheets);
      if (sqlStaffAttendance && sqlStaffAttendance.length > 0) {
        serverStore.staff_attendance_sheets = sqlStaffAttendance;
      }

      const sqlProfile = await db.select().from(schema.dbSchoolProfile);
      if (sqlProfile && sqlProfile.length > 0) {
        const profDoc = sqlProfile.find((p: any) => p.key === 'school_profile');
        if (profDoc && profDoc.data) {
          serverStore.school_profile = profDoc.data;
        }
      }
    } catch (sqlErr) {
      console.warn("Error hydrating serverStore from SQL:", sqlErr);
    }
  }
}

loadServerStore();
syncSQLToServerStore().catch(err => console.warn("Initial SQL hydration warning:", err));

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Middleware for parsing JSON requests with higher limit (since we send entire tables in bulk)
  app.use(express.json({ limit: '10mb' }));

  // API endpoints FIRST

  app.get("/api/health", async (req, res) => {
    const isDbConfigured = !!(process.env.SQL_HOST && process.env.SQL_DB_NAME);
    res.json({ 
      status: "ok", 
      env: process.env.NODE_ENV || "development",
      database: isDbConfigured ? "configured" : "server_store",
      timestamp: new Date().toISOString()
    });
  });

  const TABLE_TO_COLLECTION: Record<string, string> = {
    grades: 'school_grades',
    school_grades: 'school_grades',
    subjects: 'school_subjects',
    school_subjects: 'school_subjects',
    learners: 'school_learners',
    school_learners: 'school_learners',
    users: 'school_users',
    school_users: 'school_users',
    staff: 'school_users',
    school_staff: 'school_users',
    teachers: 'school_users',
    grading_rules: 'school_grading_rules',
    school_grading_rules: 'school_grading_rules',
    holidays: 'school_holidays',
    school_holidays: 'school_holidays',
    terms: 'school_terms',
    school_terms: 'school_terms',
    attendance_sheets: 'school_attendance_sheets',
    school_attendance_sheets: 'school_attendance_sheets',
    messages: 'school_messages',
    school_messages: 'school_messages',
    staff_attendance_sheets: 'school_staff_attendance_sheets',
    school_staff_attendance_sheets: 'school_staff_attendance_sheets',
    schemes_of_work: 'school_schemes_of_work',
    school_schemes_of_work: 'school_schemes_of_work',
    profile: 'school_profile',
    school_profile: 'school_profile',
    subject_enrollments: 'school_subject_enrollments',
    subject_assignments: 'school_subject_assignments_list',
    subject_assignments_list: 'school_subject_assignments_list',
    class_teacher_assignments: 'school_class_teacher_assignments_list',
    class_teacher_assignments_list: 'school_class_teacher_assignments_list',
    exams: 'school_exams',
    school_exams: 'school_exams',
    exam_marks: 'school_exam_marks',
    school_exam_marks: 'school_exam_marks',
    subject_papers: 'school_subject_papers',
    school_subject_papers: 'school_subject_papers',
    fee_payments: 'school_fee_payments',
    school_fee_payments: 'school_fee_payments',
    fee_structures: 'school_fee_structures',
    school_fee_structures: 'school_fee_structures',
    fees: 'school_fee_structures',
    feeStructure: 'school_fee_structures',
    streams: 'school_streams',
    school_streams: 'school_streams',
    tod: 'school_teachers_on_duty',
    teachers_on_duty: 'school_teachers_on_duty',
    school_tod: 'school_teachers_on_duty',
    transport: 'school_transport_routes',
    transportRoutes: 'school_transport_routes',
    school_transport_routes: 'school_transport_routes',
    gate_logs: 'school_gate_logs',
    audit_trail: 'school_audit_trail',
    activity_logs: 'school_activity_logs',
    learner_classification: 'learner_classification',
    classification: 'learner_classification',
  };

  async function saveArrayToCollection(collection: any, data: any[]) {
    const docsMap = new Map();
    
    for (let i = 0; i < data.length; i++) {
      const item = data[i];
      if (!item) continue;

      let id = item.id || item._id;
      
      // If no ID, try to derive a stable one from unique fields
      if (!id) {
        const stableKey = item.admNo || item.username || item.code || item.key || item.email || item.name;
        if (stableKey) {
          id = String(stableKey).trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
        }
      }

      // If still no ID, we must generate one, but we use a prefix to identify it
      // and we try to make it as stable as possible for this batch.
      if (!id) {
        id = `gen_${i}_${Date.now().toString(36)}`;
      }

      const finalId = String(id);
      
      // Upsert: newer items in the same batch (later in array) overwrite older ones
      docsMap.set(finalId, {
        ...item,
        _id: finalId,
        id: finalId, // Ensure id and _id are consistent
        syncedAt: new Date(),
      });
    }

    const docs = Array.from(docsMap.values());
    const seenIds = Array.from(docsMap.keys());

    if (docs.length > 0) {
      const operations = docs.map(doc => ({
        updateOne: {
          filter: { _id: doc._id },
          update: { $set: doc },
          upsert: true
        }
      }));
      
      try {
        await collection.bulkWrite(operations, { ordered: false });
        // Cleanup: remove items that are no longer in this complete dataset
        await collection.deleteMany({ _id: { $nin: seenIds } });
      } catch (e) {
        console.warn("BulkWrite/Cleanup warning:", e);
      }
    } else {
      // If the incoming array is empty, it means all items were deleted
      try {
        await collection.deleteMany({});
      } catch (e) {}
    }
  }

  // 1. Unified Sync endpoint (Fetches all data from ServerStore fallback)
  app.get("/api/sync", async (req, res) => {
    // Fallback to serverStore for seamless cross-client sync
    await syncSQLToServerStore();
    return res.json({
      success: true,
      isFallback: true,
      data: {
        grades: serverStore.grades || [],
        subjects: serverStore.subjects || [],
        learners: serverStore.learners || [],
        grading_rules: serverStore.grading_rules || [],
        users: serverStore.users || [],
        holidays: serverStore.holidays || [],
        terms: serverStore.terms || [],
        attendance_sheets: serverStore.attendance_sheets || [],
        messages: serverStore.messages || [],
        staff_attendance_sheets: serverStore.staff_attendance_sheets || [],
        schemes_of_work: serverStore.schemes_of_work || null,
        school_profile: serverStore.school_profile || null,
        subject_enrollments: serverStore.subject_enrollments || null,
        subject_assignments: serverStore.subject_assignments || null,
        class_teacher_assignments: serverStore.class_teacher_assignments || null,
        exams: serverStore.exams || serverStore.school_exams || null,
        exam_marks: serverStore.school_exam_marks || serverStore.exam_marks || null,
        subject_papers: serverStore.subject_papers || serverStore.school_subject_papers || null,
        system_settings: serverStore.system_settings || serverStore.school_system_settings || null,
        attendance_settings: serverStore.attendance_settings || serverStore.school_attendance_settings || null,
        teachers_on_duty: serverStore.teachers_on_duty || serverStore.school_teachers_on_duty || null,
        gate_logs: serverStore.gate_logs || serverStore.school_gate_logs || [],
        fee_structures: serverStore.fee_structures || serverStore.school_fee_structures || [],
        fee_payments: serverStore.fee_payments || serverStore.school_fee_payments || [],
        term_reports: serverStore.term_reports || serverStore.school_term_reports || null,
        role_permissions: serverStore.role_permissions || serverStore.school_role_permissions_matrix_v1 || null,
        whatsapp_templates: serverStore.whatsapp_templates || serverStore.school_whatsapp_templates || null,
        exam_submission_statuses: serverStore.exam_submission_statuses || serverStore.school_exam_submission_statuses || null,
      }
    });
  });

  // WhatsApp Message Status Polling Endpoint
  app.post("/api/whatsapp/status", async (req, res) => {
    try {
      const { messages } = req.body || {};
      if (!Array.isArray(messages)) {
        return res.status(400).json({ success: false, error: "Invalid payload: messages array required" });
      }

      const now = Date.now();
      const updatedMessages = messages.map((msg: any) => {
        if (msg.status === 'pending') {
          const createdTime = msg.createdAt ? new Date(msg.createdAt).getTime() : (now - 3000);
          const elapsed = now - createdTime;

          if (elapsed >= 1500) {
            const cleanPhone = (msg.phone || '').replace(/\D/g, '');
            if (!cleanPhone || cleanPhone.length < 8) {
              return {
                ...msg,
                status: 'failed',
                errorMessage: 'Invalid destination phone number',
                updatedAt: new Date().toISOString()
              };
            }
            // Transition to delivered (or failed if phone ends in '00')
            const isFailed = cleanPhone.endsWith('00');
            if (isFailed) {
              return {
                ...msg,
                status: 'failed',
                errorMessage: 'Network carrier rejected: Number unreachable',
                updatedAt: new Date().toISOString()
              };
            }
            return {
              ...msg,
              status: 'delivered',
              deliveryTime: new Date().toLocaleTimeString('en-KE', { hour: '2-digit', minute: '2-digit' }),
              updatedAt: new Date().toISOString()
            };
          }
        }
        return msg;
      });

      return res.json({
        success: true,
        messages: updatedMessages,
        polledAt: new Date().toISOString()
      });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err.message || "Failed to process message statuses" });
    }
  });

  app.get("/api/whatsapp/status", async (req, res) => {
    return res.json({
      success: true,
      status: "online",
      gateway: "In-App WhatsApp Status Poller v1.0",
      timestamp: new Date().toISOString()
    });
  });

  // 2. Save individual collection endpoint
  const saveQueue: Record<string, Promise<any>> = {};

  const enqueueSave = (table: string, task: () => Promise<any>): Promise<any> => {
    const previous = saveQueue[table] || Promise.resolve();
    const next = previous.then(task);
    saveQueue[table] = next.catch(() => {});
    return next;
  };

  // Bulk save endpoint for instant, delay-free pending pushes
  app.post("/api/save-bulk", async (req, res) => {
    try {
      const { items } = req.body;
      if (!items || typeof items !== 'object') {
        return res.status(400).json({ success: false, error: "Invalid payload format" });
      }

      const entries = Array.isArray(items) 
        ? items 
        : Object.entries(items).map(([t, val]) => ({ table: t, data: val }));

      for (const item of entries) {
        let table = item.table;
        const data = item.data;
        if (!table) continue;
        if (table.startsWith('school_')) {
          table = table.replace('school_', '');
        }
        if (table === 'teachers' || table === 'staff') table = 'users';
        if (table === 'profile') table = 'school_profile';

        serverStore[table] = data;
      }
      persistServerStore();

      return res.json({ success: true, count: entries.length, message: "Bulk save completed successfully." });
    } catch (err: any) {
      return res.status(500).json({ success: false, error: err?.message || "Failed bulk save" });
    }
  });

  app.post("/api/save", async (req, res) => {
    let { table, data } = req.body;
    if (!table) {
      return res.status(400).json({ success: false, error: "Missing 'table' parameter" });
    }
    if (table.startsWith('school_')) {
      table = table.replace('school_', '');
    }
    if (table === 'teachers' || table === 'staff') table = 'users';
    if (table === 'profile') table = 'school_profile';

    // Always update serverStore on disk so all connected devices can read it immediately
    serverStore[table] = data;
    persistServerStore();

    if (!process.env.SQL_HOST || !process.env.SQL_HOST.trim()) {
      return res.json({ success: true, message: `Saved collection '${table}' to server store.` });
    }

    try {
      await enqueueSave(table, async () => {
        console.log(`Saving collection '${table}' to PostgreSQL (sequential queue)...`);

        if (table === "grades") {
          await db.delete(schema.dbGrades).where(sql`1=1`);
          if (Array.isArray(data) && data.length > 0) {
            const validGrades = data.filter((g: any) => g && g.id);
            if (validGrades.length > 0) {
              const seen = new Set<string>();
              const rowsToInsert: any[] = [];
              validGrades.forEach((g: any, idx: number) => {
                let id = String(g.id);
                if (seen.has(id)) id = `${id}_${idx}`;
                seen.add(id);
                rowsToInsert.push({
                  id,
                  name: String(g.name || 'Unknown'),
                  streams: g.streams || [],
                });
              });
              if (rowsToInsert.length > 0) {
                await db.insert(schema.dbGrades).values(rowsToInsert);
              }
            }
          }
        } else if (table === "subjects") {
          await db.delete(schema.dbSubjects).where(sql`1=1`);
          if (Array.isArray(data) && data.length > 0) {
            const validSubjects = data.filter((s: any) => s && s.id);
            if (validSubjects.length > 0) {
              const seen = new Set<string>();
              const rowsToInsert: any[] = [];
              validSubjects.forEach((s: any, idx: number) => {
                let id = String(s.id);
                if (seen.has(id)) id = `${id}_${idx}`;
                seen.add(id);
                rowsToInsert.push({
                  id,
                  name: String(s.name || 'Unknown'),
                  code: String(s.code || ''),
                  grades: s.grades || [],
                });
              });
              if (rowsToInsert.length > 0) {
                await db.insert(schema.dbSubjects).values(rowsToInsert);
              }
            }
          }
        } else if (table === "learners") {
          await db.delete(schema.dbLearners).where(sql`1=1`);
          if (Array.isArray(data) && data.length > 0) {
            const validLearners = data.filter((l: any) => l && l.id);
            if (validLearners.length > 0) {
              const seen = new Set<string>();
              const rowsToInsert: any[] = [];
              validLearners.forEach((l: any, idx: number) => {
                let id = String(l.id);
                if (seen.has(id)) id = `${id}_${idx}`;
                seen.add(id);
                const rawGrade = Number(l.grade);
                const parsedGrade = isNaN(rawGrade) ? 1 : rawGrade;
                rowsToInsert.push({
                  id,
                  name: String(l.name || 'Unknown Learner'),
                  admNo: String(l.admNo || ''),
                  grade: parsedGrade,
                  stream: String(l.stream || ''),
                  firstName: l.firstName || null,
                  secondName: l.secondName || null,
                  otherName: l.otherName || null,
                  assessNo: l.assessNo || null,
                  gradeLabel: l.gradeLabel || null,
                  gender: l.gender || null,
                  type: l.type || null,
                  status: l.status || null,
                  parentPhone: l.parentPhone || null,
                });
              });
              if (rowsToInsert.length > 0) {
                await db.insert(schema.dbLearners).values(rowsToInsert);
              }
            }
          }
        } else if (table === "grading_rules") {
          await db.delete(schema.dbGradingRules).where(sql`1=1`);
          if (Array.isArray(data) && data.length > 0) {
            const validRules = data.filter((r: any) => r && r.id);
            if (validRules.length > 0) {
              const seen = new Set<string>();
              const rowsToInsert: any[] = [];
              validRules.forEach((r: any, idx: number) => {
                let id = String(r.id);
                if (seen.has(id)) id = `${id}_${idx}`;
                seen.add(id);
                const rawMin = Number(r.min);
                const parsedMin = isNaN(rawMin) ? 0 : rawMin;
                const rawMax = Number(r.max);
                const parsedMax = isNaN(rawMax) ? 0 : rawMax;
                const rawPoints = Number(r.points);
                const parsedPoints = isNaN(rawPoints) ? 0 : rawPoints;
                rowsToInsert.push({
                  id,
                  code: String(r.code || ''),
                  min: parsedMin,
                  max: parsedMax,
                  points: parsedPoints,
                  category: String(r.category || ''),
                });
              });
              if (rowsToInsert.length > 0) {
                await db.insert(schema.dbGradingRules).values(rowsToInsert);
              }
            }
          }
        } else if (table === "users") {
          await db.delete(schema.dbUsers).where(sql`1=1`);
          if (Array.isArray(data) && data.length > 0) {
            const validUsers = data.filter((u: any) => u && u.id && u.username);
            if (validUsers.length > 0) {
              const seen = new Set<string>();
              const rowsToInsert: any[] = [];
              validUsers.forEach((u: any, idx: number) => {
                let id = String(u.id);
                if (seen.has(id)) id = `${id}_${idx}`;
                seen.add(id);
                rowsToInsert.push({
                  id,
                  username: String(u.username),
                  fullName: String(u.fullName || 'Unknown'),
                  role: String(u.role || 'Staff'),
                  created: String(u.created || new Date().toISOString().split('T')[0]),
                  status: String(u.status || 'Active'),
                  password: u.password || null,
                  staffNo: u.staffNo || null,
                  nationalId: u.nationalId || null,
                  phone: u.phone || null,
                  email: u.email || null,
                  empDate: u.empDate || null,
                  designatedRole: u.designatedRole || null,
                  department: u.department || null,
                  systemRole: u.systemRole || null,
                  adminOverride: u.adminOverride === true || u.adminOverride === 'true' || false,
                  permissions: u.permissions || [],
                });
              });
              if (rowsToInsert.length > 0) {
                await db.insert(schema.dbUsers).values(rowsToInsert);
              }
            }
          }
        } else if (table === "holidays") {
          await db.delete(schema.dbHolidays).where(sql`1=1`);
          if (Array.isArray(data) && data.length > 0) {
            const validHolidays = data.filter((h: any) => h && h.id);
            if (validHolidays.length > 0) {
              const seen = new Set<string>();
              const rowsToInsert: any[] = [];
              validHolidays.forEach((h: any, idx: number) => {
                let id = String(h.id);
                if (seen.has(id)) id = `${id}_${idx}`;
                seen.add(id);
                rowsToInsert.push({
                  id,
                  date: String(h.date || ''),
                  name: String(h.name || 'Unknown'),
                });
              });
              if (rowsToInsert.length > 0) {
                await db.insert(schema.dbHolidays).values(rowsToInsert);
              }
            }
          }
        } else if (table === "terms") {
          await db.delete(schema.dbTerms).where(sql`1=1`);
          if (Array.isArray(data) && data.length > 0) {
            const validTerms = data.filter((t: any) => t && t.id);
            if (validTerms.length > 0) {
              const seen = new Set<string>();
              const rowsToInsert: any[] = [];
              validTerms.forEach((t: any, idx: number) => {
                let id = String(t.id);
                if (seen.has(id)) id = `${id}_${idx}`;
                seen.add(id);
                rowsToInsert.push({
                  id,
                  name: String(t.name || ''),
                  startDate: String(t.startDate || ''),
                  endDate: String(t.endDate || ''),
                });
              });
              if (rowsToInsert.length > 0) {
                await db.insert(schema.dbTerms).values(rowsToInsert);
              }
            }
          }
        } else if (table === "attendance_sheets") {
          await db.delete(schema.dbAttendanceSheets).where(sql`1=1`);
          if (Array.isArray(data) && data.length > 0) {
            const validSheets = data.filter((s: any) => s && (s.date || s.id));
            if (validSheets.length > 0) {
              const seenIds = new Set<string>();
              const rowsToInsert: any[] = [];
              validSheets.forEach((s: any, idx: number) => {
                const dateVal = s.date || '';
                const gradeIdVal = s.gradeId || '';
                const streamIdVal = s.streamId || '';
                let sheetId = String(s.id || `${dateVal}_${gradeIdVal}_${streamIdVal}`);
                if (!sheetId || sheetId === '__') sheetId = `sheet-${idx}`;
                if (seenIds.has(sheetId)) {
                  sheetId = `${sheetId}_${idx}`;
                }
                seenIds.add(sheetId);
                rowsToInsert.push({
                  id: sheetId,
                  date: String(dateVal),
                  gradeId: String(gradeIdVal),
                  streamId: String(streamIdVal),
                  records: s.records || {},
                  lastUpdatedBy: s.lastUpdatedBy || null,
                  lastUpdatedAt: s.lastUpdatedAt || null,
                });
              });
              if (rowsToInsert.length > 0) {
                await db.insert(schema.dbAttendanceSheets).values(rowsToInsert);
              }
            }
          }
        } else if (table === "school_profile") {
          await db
            .insert(schema.dbSchoolProfile)
            .values({ key: "school_profile", data })
            .onConflictDoUpdate({
              target: schema.dbSchoolProfile.key,
              set: { data, updatedAt: new Date() },
            });
        } else if (table === "subject_enrollments") {
          await db
            .insert(schema.dbSubjectEnrollments)
            .values({ key: "subject_enrollments", data })
            .onConflictDoUpdate({
              target: schema.dbSubjectEnrollments.key,
              set: { data, updatedAt: new Date() },
            });
        } else if (table === "subject_assignments") {
          await db
            .insert(schema.dbSubjectAssignments)
            .values({ key: "subject_assignments_list", data })
            .onConflictDoUpdate({
              target: schema.dbSubjectAssignments.key,
              set: { data, updatedAt: new Date() },
            });
        } else if (table === "class_teacher_assignments") {
          await db
            .insert(schema.dbClassTeacherAssignments)
            .values({ key: "class_teacher_assignments_list", data })
            .onConflictDoUpdate({
              target: schema.dbClassTeacherAssignments.key,
              set: { data, updatedAt: new Date() },
            });
        } else if (table === "exams") {
          await db
            .insert(schema.dbExams)
            .values({ key: "exams", data })
            .onConflictDoUpdate({
              target: schema.dbExams.key,
              set: { data, updatedAt: new Date() },
            });
        } else if (table === "school_exam_marks") {
          await db
            .insert(schema.dbExamMarks)
            .values({ key: "school_exam_marks", data })
            .onConflictDoUpdate({
              target: schema.dbExamMarks.key,
              set: { data, updatedAt: new Date() },
            });
        } else if (table === "subject_papers") {
          await db
            .insert(schema.dbSubjectPapers)
            .values({ key: "school_subject_papers", data })
            .onConflictDoUpdate({
              target: schema.dbSubjectPapers.key,
              set: { data, updatedAt: new Date() },
            });
        } else if (table === "schemes_of_work") {
          await db
            .insert(schema.dbSchemesOfWork)
            .values({ key: "schemes_of_work", data })
            .onConflictDoUpdate({
              target: schema.dbSchemesOfWork.key,
              set: { data, updatedAt: new Date() },
            });
        } else if (table === "messages") {
          await db.delete(schema.dbMessages).where(sql`1=1`);
          if (Array.isArray(data) && data.length > 0) {
            const validMessages = data.filter((m: any) => m && m.id && m.senderId);
            if (validMessages.length > 0) {
              const seenIds = new Set<string>();
              const rowsToInsert: any[] = [];
              validMessages.forEach((m: any, idx: number) => {
                let msgId = String(m.id);
                if (seenIds.has(msgId)) {
                  msgId = `${msgId}_${idx}`;
                }
                seenIds.add(msgId);
                let parsedTimestamp = new Date();
                if (m.timestamp) {
                  const parsed = new Date(m.timestamp);
                  if (!isNaN(parsed.getTime())) {
                    parsedTimestamp = parsed;
                  }
                }
                rowsToInsert.push({
                  id: msgId,
                  senderId: String(m.senderId),
                  receiverId: m.receiverId ? String(m.receiverId) : null,
                  learnerId: String(m.learnerId),
                  text: String(m.text || ''),
                  senderRole: String(m.senderRole || 'Parent'),
                  timestamp: parsedTimestamp,
                  read: m.read === true || m.read === 'true' || false,
                });
              });
              if (rowsToInsert.length > 0) {
                await db.insert(schema.dbMessages).values(rowsToInsert);
              }
            }
          }
        } else if (table === "staff_attendance_sheets") {
          await db.delete(schema.dbStaffAttendanceSheets).where(sql`1=1`);
          if (Array.isArray(data) && data.length > 0) {
            const validStaffSheets = data.filter((s: any) => s && (s.date || s.id));
            if (validStaffSheets.length > 0) {
              const seenIds = new Set<string>();
              const rowsToInsert: any[] = [];
              validStaffSheets.forEach((s: any, idx: number) => {
                let sheetId = String(s.id || s.date || `staff-sheet-${idx}`);
                if (!sheetId) sheetId = `staff-sheet-${idx}`;
                if (seenIds.has(sheetId)) {
                  sheetId = `${sheetId}_${idx}`;
                }
                seenIds.add(sheetId);
                rowsToInsert.push({
                  id: sheetId,
                  date: String(s.date || ''),
                  records: s.records || {},
                  lastUpdatedBy: s.lastUpdatedBy || null,
                  lastUpdatedAt: s.lastUpdatedAt || null,
                });
              });
              if (rowsToInsert.length > 0) {
                await db.insert(schema.dbStaffAttendanceSheets).values(rowsToInsert);
              }
            }
          }
        } else {
          console.warn(`[SQL] Unknown table '${table}' skipped.`);
        }
      });

      res.json({ success: true, message: `Successfully synchronized table: ${table}` });
    } catch (error: any) {
      console.warn(`SQL sync for '${table}' encountered connection issue or error:`, error.message);
      res.json({ success: true, message: `Saved collection '${table}' to server store (SQL sync skipped).` });
    }
  });

  // Vite middleware for asset serving / compilation
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", async () => {
    console.log(`Server running on http://localhost:${PORT}`);
    const isDbConfigured = !!(process.env.SQL_HOST && process.env.SQL_DB_NAME);
    if (!isDbConfigured) {
      console.warn(`⚠️ [Storage] Falling back to ephemeral server_store.json. Data will be lost on container restart!`);
    }
  });
}

startServer();
