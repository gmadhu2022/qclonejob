// Institute features through the API — profile, locations, courses,
// students, exports, history, ads.
import { test, expect } from "@playwright/test";
import { apiAs, ok } from "../../support/api.js";
import { TAG, BASE_URL, USERS } from "../../support/env.js";

const list = (x) => (Array.isArray(x) ? x : x?.items || x?.locations || x?.courses || x?.students || x?.ads || []);

test.describe("Institute profile", () => {
  test("Profile saves a change and is restored afterwards", async () => {
    const inst = await apiAs("institute");
    const before = await ok(inst.get("/api/institute/profile"), "profile");
    const marker = `E2E check ${Date.now()}`;
    try {
      const saved = await ok(inst.put("/api/institute/profile", { data: { ...before, designation: marker } }), "save");
      expect(saved.designation).toBe(marker);
    } finally {
      await ok(inst.put("/api/institute/profile", { data: before }), "restore");
    }
    expect((await ok(inst.get("/api/institute/profile"), "after")).designation).toBe(before.designation);
  });

  test("Dashboard summary loads with student numbers", async () => {
    const inst = await apiAs("institute");
    const s = await ok(inst.get("/api/institute/summary"), "summary");
    expect(JSON.stringify(s)).toMatch(/\d/);
  });
});

test.describe.serial("Locations and courses", () => {
  let loc, course;
  test("A new location needs pincode, contact person and mobile", async () => {
    const inst = await apiAs("institute");
    for (const [miss, msg] of [["pincode", "Pincode"], ["contact_person", "Contact Person"], ["contact_phone", "Mobile No"]]) {
      const body = { name: `${TAG} Campus`, pincode: "500001", contact_person: "E2E Person", contact_phone: "9876500000" };
      body[miss] = "";
      const r = await inst.post("/api/institute/locations", { data: body });
      expect(r.status(), miss).toBe(400);
      expect((await r.json()).detail).toContain(msg);
    }
  });

  test("Add a location, then edit it", async () => {
    const inst = await apiAs("institute");
    await ok(inst.post("/api/institute/locations", { data: { name: `${TAG} Campus`, city: "Hyderabad",
      state: "Telangana", pincode: "500001", contact_person: "E2E Person", contact_phone: "9876500000" } }), "add");
    loc = list(await ok(inst.get("/api/institute/locations"), "locations")).find((l) => l.name === `${TAG} Campus`);
    expect(loc).toBeTruthy();
    await ok(inst.put(`/api/institute/locations/${loc.id}`, { data: { ...loc, city: "Secunderabad" } }), "edit");
    const again = list(await ok(inst.get("/api/institute/locations"), "locations")).find((l) => l.id === loc.id);
    expect(again.city).toBe("Secunderabad");
  });

  test("Add a course at that location; seats must be a number; duplicates refused", async () => {
    const inst = await apiAs("institute");
    expect((await inst.post("/api/institute/courses", { data: { name: `${TAG} Electrician`, seats: "many", location_id: loc.id } })).status()).toBe(400);
    await ok(inst.post("/api/institute/courses", { data: { name: `${TAG} Electrician`, seats: 40, current_strength: 32, location_id: loc.id } }), "add course");
    const dup = await inst.post("/api/institute/courses", { data: { name: `${TAG} Electrician`, seats: 40, location_id: loc.id } });
    expect(dup.status()).toBe(400);
    course = list(await ok(inst.get("/api/institute/courses"), "courses")).find((c) => c.name === `${TAG} Electrician`);
    expect(course).toBeTruthy();
  });

  test("Edit the course, then delete the course and the location", async () => {
    const inst = await apiAs("institute");
    await ok(inst.put(`/api/institute/courses/${course.id}`, { data: { ...course, seats: 45 } }), "edit course");
    await ok(inst.delete(`/api/institute/courses/${course.id}`), "delete course");
    expect(list(await ok(inst.get("/api/institute/courses"), "courses")).find((c) => c.id === course.id)).toBeFalsy();
    await ok(inst.delete(`/api/institute/locations/${loc.id}`), "delete location");
    expect(list(await ok(inst.get("/api/institute/locations"), "locations")).find((l) => l.id === loc.id)).toBeFalsy();
  });
});

test.describe("Students", () => {
  test("Student list, search by email and full student view work", async () => {
    const inst = await apiAs("institute");
    const all = list(await ok(inst.get("/api/institute/students"), "students"));
    const me = all.find((s) => (s.email || "").toLowerCase() === USERS.jobseeker.email());
    expect(me, "the test job seeker (uploaded by this institute) is listed").toBeTruthy();
    const found = await ok(inst.get(`/api/institute/students?email=${encodeURIComponent(USERS.jobseeker.email())}`), "search");
    expect(JSON.stringify(found)).toContain(USERS.jobseeker.email());
    const one = await ok(inst.get(`/api/institute/students/${me.id}`), "view");
    expect(one.id).toBe(me.id);
  });

  test("Students export downloads an Excel file", async () => {
    const inst = await apiAs("institute");
    const r = await inst.get("/api/institute/students-export");
    expect(r.status()).toBe(200);
    const body = await r.body();
    expect(body.subarray(0, 2).toString()).toBe("PK");       // every .xlsx is a zip
  });

  test("Upload and download history are listed", async () => {
    const inst = await apiAs("institute");
    await ok(inst.get("/api/institute/upload-history"), "upload history");
    await ok(inst.get("/api/institute/download-history"), "download history");
  });
});

test.describe.serial("Institute ads (Post a Ad)", () => {
  let ad;
  test("Scroller ad: text is required and limited in length", async () => {
    const inst = await apiAs("institute");
    expect((await inst.post("/api/institute/ads", { data: { ad_format: "scroller", title: `${TAG} Scroller` } })).status()).toBe(400);
    const tooLong = await inst.post("/api/institute/ads", { data: { ad_format: "scroller", title: `${TAG} Scroller`, text_content: "x".repeat(2000) } });
    expect(tooLong.status()).toBe(400);
    expect((await inst.post("/api/institute/ads", { data: { ad_format: "banner", title: `${TAG} X` } })).status()).toBe(400);
  });

  test("Post a scroller ad and a flyer ad; both are listed", async () => {
    const inst = await apiAs("institute");
    await ok(inst.post("/api/institute/ads", { data: { ad_format: "scroller", title: `${TAG} Scroller`,
      text_content: "Admissions open for the 2027 batch" } }), "scroller");
    await ok(inst.post("/api/institute/ads", { data: { ad_format: "flyer", title: `${TAG} Flyer`,
      image_url: `${BASE_URL}/stella/stella-open.webp`, media_type: "image" } }), "flyer");
    const ads = list(await ok(inst.get("/api/institute/ads"), "ads"));
    ad = ads.find((a) => a.title === `${TAG} Scroller`);
    expect(ad).toBeTruthy();
    expect(ads.find((a) => a.title === `${TAG} Flyer`)).toBeTruthy();
  });

  test("Edit the ad text, then delete both ads", async () => {
    const inst = await apiAs("institute");
    await ok(inst.put(`/api/institute/ads/${ad.id}`, { data: { ...ad, text_content: "Admissions open — apply now" } }), "edit");
    for (const a of list(await ok(inst.get("/api/institute/ads"), "ads")).filter((x) => (x.title || "").startsWith(TAG))) {
      await ok(inst.delete(`/api/institute/ads/${a.id}`), "delete");
    }
    expect(list(await ok(inst.get("/api/institute/ads"), "ads")).filter((x) => (x.title || "").startsWith(TAG))).toEqual([]);
  });
});
