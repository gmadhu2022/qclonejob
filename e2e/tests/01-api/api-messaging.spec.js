// Messages between recruiter and job seeker, blocking, chat settings,
// notifications.
import { test, expect } from "@playwright/test";
import { apiAs, ok } from "../../support/api.js";
import { TAG } from "../../support/env.js";

const list = (x) => (Array.isArray(x) ? x : x?.items || x?.messages || x?.conversations || x?.notifications || []);

test.describe.serial("Messages between recruiter and job seeker", () => {
  let seekerUserId, recruiterUserId;

  test("Recruiter opens a chat with the job seeker and sends a message", async () => {
    const seeker = await apiAs("jobseeker");
    const me = await ok(seeker.get("/api/jobseeker/profile"), "profile");
    const rec = await apiAs("recruiter");
    const start = await ok(rec.post("/api/chat/start", { data: { jobseeker_id: me.id } }), "start");
    seekerUserId = start.user_id;
    const sent = await ok(rec.post("/api/chat/send", { data: { recipient_user_id: seekerUserId, body: `${TAG} Hello, are you available?` } }), "send");
    expect(sent.mine).toBe(true);
    recruiterUserId = (await ok(rec.get("/api/auth/me"), "me")).id;
  });

  test("Job seeker sees the conversation, the unread count and the message", async () => {
    const seeker = await apiAs("jobseeker");
    const unread = await ok(seeker.get("/api/chat/unread-count"), "unread");
    expect(JSON.stringify(unread)).toMatch(/[1-9]/);
    const convs = list(await ok(seeker.get("/api/chat/conversations"), "conversations"));
    expect(convs.length).toBeGreaterThan(0);
    const thread = list(await ok(seeker.get(`/api/chat/with/${recruiterUserId}`), "thread"));
    expect(JSON.stringify(thread)).toContain("are you available?");
  });

  test("Job seeker replies and the recruiter receives it", async () => {
    const seeker = await apiAs("jobseeker");
    await ok(seeker.post("/api/chat/send", { data: { recipient_user_id: recruiterUserId, body: `${TAG} Yes, I am available.` } }), "reply");
    const rec = await apiAs("recruiter");
    const thread = list(await ok(rec.get(`/api/chat/with/${seekerUserId}`), "thread"));
    expect(JSON.stringify(thread)).toContain("I am available");
  });

  test("An empty message is refused", async () => {
    const rec = await apiAs("recruiter");
    expect((await rec.post("/api/chat/send", { data: { recipient_user_id: seekerUserId, body: "   " } })).status()).toBe(400);
  });

  test("After the job seeker blocks the recruiter, the recruiter can't message them; unblocking allows it again", async () => {
    const seeker = await apiAs("jobseeker");
    await ok(seeker.post(`/api/chat/block/${recruiterUserId}`), "block");
    const blocked = await ok(seeker.get("/api/chat/blocked"), "blocked list");
    expect(JSON.stringify(blocked)).toContain(String(recruiterUserId));
    const rec = await apiAs("recruiter");
    const r = await rec.post("/api/chat/send", { data: { recipient_user_id: seekerUserId, body: `${TAG} test` } });
    expect(r.status()).toBe(403);
    await ok(seeker.post(`/api/chat/unblock/${recruiterUserId}`), "unblock");
    await ok(rec.post("/api/chat/send", { data: { recipient_user_id: seekerUserId, body: `${TAG} after unblock` } }), "send again");
  });

  test("Chat settings can be read and saved; online heartbeat works", async () => {
    const seeker = await apiAs("jobseeker");
    const s = await ok(seeker.get("/api/chat/settings"), "settings");
    await ok(seeker.put("/api/chat/settings", { data: s }), "save settings");
    await ok(seeker.post("/api/chat/heartbeat"), "heartbeat");
  });
});

test.describe("Notifications", () => {
  test("Job seeker's notifications list, mark one read, mark all read", async () => {
    const seeker = await apiAs("jobseeker");
    const notes = list(await ok(seeker.get("/api/notifications"), "list"));
    if (notes.length) await ok(seeker.post(`/api/notifications/${notes[0].id}/read`), "read one");
    await ok(seeker.post("/api/notifications/read-all"), "read all");
    const after = list(await ok(seeker.get("/api/notifications"), "list"));
    expect(after.every((n) => n.is_read !== false)).toBeTruthy();
  });
});
