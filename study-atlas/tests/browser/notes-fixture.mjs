import { authFixture } from "./auth-fixture.mjs";
import { createServer } from "node:http";

export const pdfId = "e54402ba-6e15-4828-acc0-bed7a9013c52";
export const guideId = "7154a10e-a37e-44db-9ec8-ce6bfe82da02";
export const legacyId = "50d6084d-7db3-4cae-8401-a27eaf48f11e";
export const otherFolder = "22a30a62-8ed8-493f-96dc-cf00cf45ae14";
export const fixtureURL = "http://127.0.0.1:3277";

export function samplePdf(lesson = false) {
  const headings = lesson === "cash-flow" ? [
    [10, 770, "FINANCIAL REPORTING  /  STUDY NOTES"],
    [31, 734, "Cash flow examples"],
    [12, 700, "Practice notes  |  Cash and non-cash items"],
    [16, 664, "Start with movements in cash"],
    [12, 640, "Separate cash receipts and payments from accrued income and expenses."],
    [12, 615, "A non-cash adjustment is not by itself a receipt or payment."],
    [16, 558, "Worked example"],
    [12, 533, "A sale recorded on credit does not increase cash until the customer pays."],
    [16, 468, "Questions to review"],
    [12, 442, "1. Does this event change cash today?"],
    [12, 422, "2. Where would you check the supporting information?"],
  ] : [
    [10, 770, "AUDIT  /  STUDY NOTES"],
    [31, 734, "Audit sampling"],
    [12, 700, "Chapter 04  |  Evidence and test design"],
    [16, 664, "Start with the assertion"],
    [12, 640, "Sampling begins with what an auditor needs to conclude, not how"],
    [12, 620, "many items to inspect. Link the procedure to the assertion at risk."],
    [12, 600, "A completeness test and an existence test sample different populations."],
    [16, 551, "Work from the population"],
    [12, 527, "Define the population and the unit of selection before choosing the"],
    [12, 507, "sample. Check that the population is complete for the period."],
    [16, 458, "Example: sales cut-off"],
    [12, 434, "Select dispatch records just before and just after the reporting date."],
    [12, 414, "Compare the dispatch date with the invoice and the ledger posting."],
    [12, 394, "Investigate exceptions before drawing a conclusion about the population."],
    [16, 345, "Questions to review"],
    [12, 321, "1. Which direction of testing addresses completeness?"],
    [12, 301, "2. When should you stratify a population?"],
  ];
  const stream = lesson ? "0.12 0.16 0.23 rg\n" + headings.map(([size,y,label]) =>
    `BT /F1 ${size} Tf 64 ${y} Td (${label}) Tj ET`).join("\n") : "q Q";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 6 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 6 0 R >> >> /Contents 5 0 R >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let source = "%PDF-1.4\n";
  const offsets = objects.map((object, index) => {
    const offset = source.length;
    source += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const xref = source.length;
  source += `xref\n0 7\n0000000000 65535 f \n`;
  source += offsets.map((offset) => String(offset).padStart(10, "0") + " 00000 n \n").join("");
  source += `trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(source);
}

if (process.argv[1]?.endsWith("/notes-fixture.mjs")) {
  let tables, owner, otherOwner, auth;
  const storage = new Map();
  function reset() {
    owner = crypto.randomUUID();
    otherOwner = crypto.randomUUID();
    auth = authFixture(owner);
    tables = {
      profiles: [],
      folders: [{ id: otherFolder, user_id: otherOwner, name: "Private folder" }],
      reader_documents: [{
        id: pdfId, owner_id: owner, kind: "Module", title: "Existing PDF",
        pages: 2, questions: [], published: false,
      }],
      reader_marks: [{
        document_id: pdfId, user_id: owner, page: 1, revision: pdfId,
        value: [{ tool: "Pen", points: [[0.1, 0.1], [0.2, 0.2]] }],
      }],
      lecture_notes: [{ id: legacyId, user_id: owner, title: "Existing file", preview: "Existing file contents" }],
      materials: [{ id: guideId, user_id: owner, title: "Existing notebook", category: "textbook" }],
      analyses: [{
        material_id: guideId, kind: "notes", materials: { user_id: owner },
        payload: { sections: [{ title: "Audit section", bullets: ["Preserved notebook content."] }] },
      }],
      notes_position: [],
      side_notes: [],
      note_clips: [],
      study_days: [],
      pomodoro_sessions: [],
      app_settings: [],
      cards: [],
      card_reviews: [],
      card_progress: [],
      study_cards: [],
      exam_questions: [],
      exam_question_progress: [],
    };
    storage.clear();
    storage.set(owner + "/" + pdfId + ".pdf", samplePdf());
  }
  reset();

  createServer(async (request, response) => {
    const url = new URL(request.url, fixtureURL);
    const method = request.method;
    const json = (data, status = 200) => {
      response.writeHead(status, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" });
      response.end(JSON.stringify(data));
    };
    try {
      if (url.pathname === "/reset") {
        if (method === "POST") {
          reset();
          const resume = url.searchParams.get("resume");
          if (resume) {
            const doc = tables.reader_documents[0];
            if (resume === "long") doc.title = "Notes".repeat(36);
            if (resume === "paper") {
              doc.kind = "Past paper";
              doc.questions.push({ label: "Q1(a)", page: 2, top: 0.25, cards: [crypto.randomUUID()] });
            }
            if (resume === "foreign") doc.owner_id = otherOwner;
            if (resume === "deleted") tables.reader_documents = [];
            const existing = resume === "file" || resume === "guide";
            tables.notes_position.push({
              user_id: resume === "wrong-user" ? otherOwner : owner,
              document_type: existing ? resume : "reader",
              document_id: resume === "guide" ? guideId : resume === "file" ? legacyId : pdfId,
              page: existing ? 1 : Number(url.searchParams.get("page") ?? 2),
            });
          }
          if (url.searchParams.has("course")) {
            const subject = crypto.randomUUID();
            tables.course_subjects = [{id:subject,user_id:owner,name:"Financial reporting"}];
            tables.course_chapters = [{id:crypto.randomUUID(),subject_id:subject,title:"Leases",difficulty:"medium",lecture_done:true}];
          }
          if (url.searchParams.has("courseDocs")) {
            const titles = [["Module", "FR · Ch 10 Segments"], ["Module", "FR · Ch 2 Leases"], ["Module", "FR · Ch 1 Introduction"],
              ["Past paper", "FR · Exam May 2025"], ["Past paper", "FR · Exam Nov 2025"], ["RTP", "AUDIT · RTP Nov 2026"],
              ["MTP", "IDT · MTP Series 1 Mar 2026"], ["Module", "IDT · Ch 31 Customs: Refund"], ["Module", "DT · Ch 3 Residence"]];
            tables.reader_documents.push(...titles.map(([kind, title]) => ({
              id: crypto.randomUUID(), owner_id: otherOwner, kind, title, pages: 2, questions: [], published: true,
            })));
          }
          if (url.searchParams.has("cards")) tables.cards.push({
            id:crypto.randomUUID(), is_official:false, material_id:null, topic:"Fractions",
            prompt:"What is one half as a decimal?", answer:"0.5", rank:"N",
            created_at:new Date().toISOString(), due:new Date().toISOString(),
          });
          if (url.searchParams.has("folio")) {
            tables.app_settings.push({ user_id: owner, key: "studyPlan", value: {
              course: "CA Final", group: "Both groups", subjects: ["AFM", "FR", "Audit", "DT", "IDT", "IBS"],
              days: [0,1,2,3,4,5,6], start: "2026-01-01", examDate: "2027-01-01",
            } });
            tables.reader_documents[0].title = "Audit sampling";
            tables.materials[0].title = "Lease accounting";
            tables.lecture_notes[0].title = "Valuation formulas";
            storage.set(owner + "/" + pdfId + ".pdf", samplePdf(true));
            for (const name of ["Revision notes", "Practice sets"]) {
              tables.folders.push({id: crypto.randomUUID(), user_id: owner, name});
            }
            if (tables.cards.length) Object.assign(tables.cards[0], {
              topic: "Audit evidence", prompt: "What is sampling risk?",
              answer: "The risk that a sample leads to a different conclusion than testing the entire population.",
            });
            tables.study_days.push({
              user_id: owner, date: new Date(Date.now()+330*60000).toISOString().slice(0,10),
              updated_at: new Date().toISOString(), completed: false, target: "", studied: "",
              tasks: ["Review sampling risk and sampling methods", "Finish 3 lease accounting questions",
                "Check audit evidence flashcards", "Read the valuation chapter"].map((text, i) => ({
                id: crypto.randomUUID(), text, priority: i === 0 ? "important" : "normal", completed: false, carriedFromDate: null,
              })),
            });
          }
          if (url.searchParams.has("subjectCanvas")) {
            tables.app_settings.push({ user_id: owner, key: "studyPlan", value: {
              course: "CA Final", group: "Both groups", subjects: ["AFM", "FR", "Audit", "DT", "IDT", "IBS"],
              days: [0,1,2,3,4,5,6], start: "2026-01-01", examDate: "2027-01-01",
            } });
            tables.reader_documents[0].title = "Audit sampling";
            tables.materials[0].title = "Lease accounting";
            tables.materials[0].subject = "Financial Reporting";
            tables.lecture_notes[0].title = "Valuation formulas";
            const frFolder = { id: crypto.randomUUID(), user_id: owner, name: "FR revision" };
            tables.folders.push(frFolder);
            const frFile = crypto.randomUUID();
            tables.reader_documents.push({
              id: frFile, owner_id: owner, kind: "Module", title: "Cash flow examples",
              pages: 2, questions: [], published: false, folder_id: frFolder.id,
            });
            storage.set(owner + "/" + frFile + ".pdf", samplePdf("cash-flow"));
            storage.set(owner + "/" + pdfId + ".pdf", samplePdf(true));
            tables.study_days = [{
              user_id: owner, date: new Date(Date.now()+330*60000).toISOString().slice(0,10),
              updated_at: new Date().toISOString(), completed: false, target: "", studied: "",
              tasks: ["Audit: review sampling risk", "FR: finish 3 lease accounting questions", "Read the valuation chapter"].map(text => ({
                id: crypto.randomUUID(), text, priority: "normal", completed: false, carriedFromDate: null,
              })),
            }];
          }
          if (url.searchParams.has("reviewSubjects")) {
            const samples = [
              ["Advanced Financial Management", "When does a long forward gain value?", "When the forward price for the same delivery date rises above the price you agreed to pay."],
              ["Advanced Financial Management", "What is a hedge?", "A position taken to offset risk."],
              ["Financial Reporting", "What is the recoverable amount?", "The higher of value in use and fair value less costs of disposal."],
              ["Advanced Auditing, Assurance and Professional Ethics", "What is a test of controls?", "An audit procedure that tests the operating effectiveness of controls."],
              ["Direct Tax Laws and International Taxation", "What is withholding tax?", "Tax deducted at source."],
              ["Indirect Tax Laws", "What does input tax credit offset?", "Eligible output tax liability."],
              ["Integrated Business Solutions", "What belongs in a recommendation?", "A decision, evidence and key risks."],
            ];
            if (url.searchParams.has("longReview")) {
              samples[6][1] = "A retailer reports rising sales but is struggling to pay suppliers. Which parts of its working capital cycle would you examine before recommending a larger credit facility?";
              samples[6][2] = [
                "Start with the cash conversion cycle. Compare inventory days and collection days with the time the business takes to pay suppliers.",
                "1. Inventory\nBreak down stock by age and product line. Rising sales can hide unsold seasonal goods. Check whether slow-moving stock can be returned or marked down.",
                "2. Receivables\nCompare actual collections with agreed terms. Review overdue balances, disputes and the concentration of credit sales among a few customers.",
                "3. Payables\nCheck for lost discounts, shorter supplier terms or payments already overdue. Extending payment dates without agreement could interrupt deliveries.",
                "4. Recommendation\nModel weekly cash flows under slower collection and lower sales. Address avoidable delays first, then size the facility for the remaining seasonal funding gap.",
              ].join("\n\n");
            }
            tables.cards.push(...samples.map(([subject_name, prompt, answer], i) => ({
              id: crypto.randomUUID(), subject_name, prompt, answer, is_official: false,
              state: 0, material_id: crypto.randomUUID(), material_title: i === 0 ? "Forwards" : "Revision",
              rank: "N", created_at: new Date().toISOString(), due: new Date().toISOString(),
            })));
          }
          if (url.searchParams.has("sources")) {
            // Two official FR cards, one of them from a past paper, and two FR MCQs sharing a case.
            const subject = { code: "FR", name: "Financial Reporting", courses: { is_published: true } };
            const chapter = { id: crypto.randomUUID(), number: "2", title: "Leases" };
            const official = ["When is a lease classified as finance?", "RTP: compute the lease liability."].map(prompt => ({
              id: crypto.randomUUID(), is_official: true, subject_code: "FR", subject_name: subject.name,
              chapter_id: chapter.id, chapter_number: "2", chapter_title: "Leases", topic: "Leases", prompt, answer: "See Ind AS 116.",
              state: 0, rank: "N", created_at: new Date().toISOString(), due: new Date().toISOString(),
            }));
            tables.cards.push(...official);
            tables.study_cards.push({ id: official[1].id, owner_id: null, source_kind: "exam" });
            tables.exam_questions.push(...["Which standard covers leases?", "Which rate discounts the payments?"].map((body, i) => ({
              id: crypto.randomUUID(), kind: "mcq", source_label: "RTP May 2026", number: String(i + 1), topic: "Leases", body,
              options: i ? ["Implicit rate", "Prime rate", "Repo rate", "Tax rate"] : ["Ind AS 2", "Ind AS 116", "Ind AS 7", "Ind AS 1"],
              correct_option: i ? "a" : "b", sort_order: i, chapter_id: chapter.id, created_at: new Date().toISOString(),
              catalog_subjects: subject, catalog_chapters: chapter, exam_cases: { title: "Omega Ltd", body: "Omega leases a machine for five years." },
            })));
          }
          if (url.searchParams.has("scheduled")) {
            const scheduled = {
              id: crypto.randomUUID(), is_official: false, material_id: crypto.randomUUID(),
              material_title: "Geometry", subject_name: "Geometry", topic: "Triangles",
              prompt: "How many sides does a triangle have?", answer: "Three", rank: "S",
              state: 2, reps: 1, created_at: new Date().toISOString(),
              due: new Date(Date.now() + 3 * 86400000).toISOString(),
            };
            tables.cards.push(scheduled);
            tables.card_reviews.push({ user_id: owner, card_id: scheduled.id, rating: 1, reviewed_at: new Date().toISOString() });
          }
        }
        return json({ ok: true, owner });
      }
      if (method === "OPTIONS") {
        response.writeHead(204, {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, PUT, OPTIONS",
          "Access-Control-Allow-Headers": "*",
        });
        return response.end();
      }
      if (url.pathname === "/auth/v1/user" && request.headers.authorization?.endsWith("-fixture")) {
        const id = request.headers.authorization === "Bearer second-fixture" ? otherOwner : owner;
        return json({ id, email: "student@example.test", user_metadata: {} });
      }
      const chunks = [];
      for await (const chunk of request) chunks.push(chunk);
      const body = Buffer.concat(chunks);
      if (url.pathname.startsWith("/auth/v1/")) return auth(url,request,response,json,body);
      if (url.pathname === "/storage/v1/object/sign/atlas-reader" && method === "POST") {
        const { paths } = JSON.parse(body.toString());
        return json(paths.map((path) => ({ path, signedURL: `/object/sign/atlas-reader/${path}?token=fixture`, error: null })));
      }
      if (url.pathname === "/storage/v1/object/atlas-reader" && method === "DELETE") {
        const { prefixes } = JSON.parse(body.toString());
        for (const path of prefixes) storage.delete(path);
        return json(prefixes.map((name) => ({ name })));
      }
      if (url.pathname.startsWith("/storage/v1/object/atlas-reader/") && method === "POST") {
        const path = url.pathname.slice("/storage/v1/object/atlas-reader/".length);
        storage.set(path, body);
        return json({ Key: "atlas-reader/" + path });
      }
      const object = url.pathname.match(/^\/storage\/v1\/object\/(?:upload\/sign\/|authenticated\/|sign\/)?atlas-reader\/(.+)$/);
      if (object) {
        const path = object[1];
        if (method === "POST") {
          return url.pathname.includes("/upload/sign/")
            ? json({ url: `/object/upload/sign/atlas-reader/${path}?token=fixture` })
            : json({ signedURL: `/object/sign/atlas-reader/${path}?token=fixture` });
        }
        if (method === "PUT") {
          const form = await new Request(url, { method: "PUT", headers: request.headers, body }).formData();
          storage.set(path, Buffer.from(await form.get("").arrayBuffer()));
          return json({});
        }
        const file = storage.get(path);
        if (!file) return json({ message: "Missing fixture PDF" }, 404);
        const type = path.endsWith(".webp") ? "image/webp" : path.endsWith(".png") ? "image/png" : "application/pdf";
        response.writeHead(200, { "Content-Type": type, "Access-Control-Allow-Origin": "*" });
        return response.end(file);
      }

      const table = url.pathname.replace("/rest/v1/", "");
      if (table === "rpc/solved_reader_cards") return json([]);
      if (table === "rpc/study_card_counts") return json([{total_cards:tables.cards.length,new_available:tables.cards.filter(card=>!card.state).length}]);
      if (table === "rpc/study_due_queue") return json(tables.cards.filter(card => !card.state));
      if (table === "rpc/study_visible_cards" && url.searchParams.has("id")) {
        const card = tables.cards.find(card => url.searchParams.get("id") === "eq." + card.id);
        return json(request.headers.accept?.includes("vnd.pgrst.object") ? card ?? null : card ? [card] : []);
      }
      if (["rpc/study_card_rows", "rpc/study_visible_cards"].includes(table)) return json(tables.cards);
      if (table === "rpc/check_rate_limit") {
        return json([{ ok: true, remaining: 19, reset_at: new Date().toISOString(), retry_after_seconds: 1 }]);
      }
      const rows = tables[table] ?? [];
      const matching = rows.filter((row) => [...url.searchParams].every(([field, filter]) => {
        if (filter.startsWith("eq.")) return String(field.split(".").reduce((value, part) => value?.[part], row)) === filter.slice(3);
        if (filter.startsWith("in.(")) return filter.slice(4, -1).split(",").includes(String(row[field]));
        if (filter === "not.is.null") return row[field] != null;
        if (filter.startsWith("gt.")) return Number(row[field]) > Number(filter.slice(3));
        if (field === "or" && filter.includes("document_id.eq."))
          return filter.includes("(document_id.eq." + row.document_id) || filter.includes("source_document_id.eq." + row.source_document_id);
        if (field === "or") return row.published || filter.includes("owner_id.eq." + row.owner_id);
        return true;
      }));
      const single = request.headers.accept?.includes("vnd.pgrst.object");
      const [orderBy, direction] = (url.searchParams.get("order") ?? "").split(".");
      if (orderBy && method === "GET")
        matching.sort((a, b) => (direction === "desc" ? -1 : 1) * (Number(a[orderBy]) - Number(b[orderBy])));
      if (method === "GET") return json(single ? matching[0] ?? null : matching);
      if (!tables[table]) return json({ message: "Unexpected fixture write to " + table }, 400);
      if (method === "DELETE") {
        for (const row of matching) rows.splice(rows.indexOf(row), 1);
        return json(matching);
      }
      const data = JSON.parse(body.toString());
      if (method === "PATCH") {
        matching.forEach((row) => Object.assign(row, data));
        return json(matching);
      }
      if (method === "POST") {
        if (table === "app_settings") {
          for (const entry of data) {
            const existing = rows.find(row => row.user_id === entry.user_id && row.key === entry.key);
            if (existing) Object.assign(existing, entry);
            else rows.push(entry);
          }
          return json(data, 201);
        }
        if (table === "card_progress") {
          const card = tables.cards.find(c => c.id === data.card_id);
          if (card) Object.assign(card, data);
          const index = rows.findIndex(r => r.card_id === data.card_id && r.user_id === data.user_id);
          if (index >= 0) rows.splice(index, 1);
        }
        if (table === "side_notes") {
          const index = rows.findIndex((row) => row.user_id === data.user_id && row.document_id === data.document_id);
          if (index >= 0) rows.splice(index, 1);
          rows.unshift(data);
          return json(single ? data : [data], 201);
        }
        if (table === "notes_position") {
          const index = rows.findIndex((row) => row.user_id === data.user_id);
          if (index >= 0) rows.splice(index, 1);
        }
        const row = { id: crypto.randomUUID(), questions: [], published: false, background: "blank", ...data };
        rows.unshift(row);
        return json(single ? row : [row], 201);
      }
      return json({ message: "Unexpected fixture method" }, 400);
    } catch (error) {
      console.error(error);
      return json({ message: "Fixture request failed" }, 500);
    }
  }).listen(3277, "127.0.0.1");
}
