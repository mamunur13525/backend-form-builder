/// <reference types="jest" />
import request from "supertest";
import app from "../app";

const api = request(app);

const createTestUser = async () => {
  const email = `gallery_${Date.now()}_${Math.random().toString(36).substring(2, 7)}@example.com`;
  await api.post("/api/v1/auth/register").send({
    name: "Gallery User",
    email,
    password: "password123",
  });
  const loginRes = await api.post("/api/v1/auth/login").send({
    email,
    password: "password123",
  });
  return {
    authToken: loginRes.body.data.tokens.accessToken as string,
  };
};

describe("My Gallery API Endpoints", () => {
  it("requires authentication", async () => {
    const res = await api.get("/api/v1/gallery");
    expect(res.status).toBe(401);
  });

  it("saves uploaded/linked images, infers mediaType, deduplicates URLs, and removes items", async () => {
    const { authToken } = await createTestUser();

    const saveImageRes = await api
      .post("/api/v1/gallery")
      .set("Authorization", `Bearer ${authToken}`)
      .send({
        url: "https://example.com/photo.jpg",
        name: "photo.jpg",
        source: "link",
      });
    expect(saveImageRes.status).toBe(201);
    expect(saveImageRes.body.data.mediaType).toBe("image");

    const saveGifRes = await api
      .post("/api/v1/gallery")
      .set("Authorization", `Bearer ${authToken}`)
      .send({
        url: "https://example.com/dance.gif",
        source: "link",
      });
    expect(saveGifRes.status).toBe(201);
    expect(saveGifRes.body.data.mediaType).toBe("gif");

    const saveIconRes = await api
      .post("/api/v1/gallery")
      .set("Authorization", `Bearer ${authToken}`)
      .send({
        url: "https://example.com/badge.svg",
        source: "link",
      });
    expect(saveIconRes.status).toBe(201);
    expect(saveIconRes.body.data.mediaType).toBe("icon");

    // Re-saving same URL as cover image should deduplicate and preserve "link" source
    await api
      .post("/api/v1/gallery")
      .set("Authorization", `Bearer ${authToken}`)
      .send({
        url: "https://example.com/photo.jpg",
        source: "cover",
      });

    const listRes = await api
      .get("/api/v1/gallery")
      .set("Authorization", `Bearer ${authToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(3);

    const photoItem = listRes.body.data.find(
      (item: { url: string }) => item.url === "https://example.com/photo.jpg"
    );
    expect(photoItem.source).toBe("link");

    const deleteRes = await api
      .delete(`/api/v1/gallery/${photoItem.id}`)
      .set("Authorization", `Bearer ${authToken}`);
    expect(deleteRes.status).toBe(200);

    const listAfterDelete = await api
      .get("/api/v1/gallery")
      .set("Authorization", `Bearer ${authToken}`);
    expect(listAfterDelete.body.data).toHaveLength(2);
  });

  it("discovers existing form cover images into My Gallery and respects removed items", async () => {
    const { authToken } = await createTestUser();

    const formRes = await api
      .post("/api/v1/forms")
      .set("Authorization", `Bearer ${authToken}`)
      .send({ title: "Gallery Sync Form" });
    const formId = formRes.body.data.id as string;
    const pageId = formRes.body.data.pages[0]._id as string;

    await api
      .patch(`/api/v1/forms/${formId}/pages/${pageId}`)
      .set("Authorization", `Bearer ${authToken}`)
      .send({
        coverImage: {
          url: "https://example.com/existing-cover.png",
          alt: "Existing Cover",
          layout: "top",
        },
      });

    const listRes = await api
      .get("/api/v1/gallery")
      .set("Authorization", `Bearer ${authToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(1);
    expect(listRes.body.data[0].url).toBe("https://example.com/existing-cover.png");
    expect(listRes.body.data[0].source).toBe("cover");

    // Removing from gallery must not resurface on subsequent GET
    const id = listRes.body.data[0].id as string;
    await api
      .delete(`/api/v1/gallery/${id}`)
      .set("Authorization", `Bearer ${authToken}`);

    const listAfterRemove = await api
      .get("/api/v1/gallery")
      .set("Authorization", `Bearer ${authToken}`);
    expect(listAfterRemove.body.data).toHaveLength(0);
  });
});
