import { StatusCodes } from 'http-status-codes';
import { request } from './lib';
import {
  getTokenAndUserId,
  shouldAuthorizationBeTested,
  removeTokenUser,
} from './utils';
import {
  usersRoutes,
  categoriesRoutes,
  articlesRoutes,
  commentsRoutes,
} from './endpoints';

describe('Hacker scope: pagination & sorting (e2e)', () => {
  const unauthorizedRequest = request;
  const commonHeaders: Record<string, string> = { Accept: 'application/json' };
  let mockUserId: string | undefined;

  beforeAll(async () => {
    if (shouldAuthorizationBeTested) {
      const result = await getTokenAndUserId(unauthorizedRequest);
      commonHeaders['Authorization'] = result.token;
      mockUserId = result.mockUserId;
    }
  });

  afterAll(async () => {
    if (mockUserId) {
      await removeTokenUser(unauthorizedRequest, mockUserId, commonHeaders);
    }
    if (commonHeaders['Authorization']) {
      delete commonHeaders['Authorization'];
    }
  });

  describe('backward compatibility', () => {
    it('GET /user without pagination returns an array', async () => {
      const res = await unauthorizedRequest
        .get(usersRoutes.getAll)
        .set(commonHeaders);
      expect(res.status).toBe(StatusCodes.OK);
      expect(Array.isArray(res.body)).toBe(true);
    });

    it('GET /article without pagination returns an array', async () => {
      const res = await unauthorizedRequest
        .get(articlesRoutes.getAll)
        .set(commonHeaders);
      expect(res.status).toBe(StatusCodes.OK);
      expect(Array.isArray(res.body)).toBe(true);
    });
  });

  describe('category list', () => {
    it('returns { total, page, limit, data } when page is set', async () => {
      const listBefore = await unauthorizedRequest
        .get(categoriesRoutes.getAll)
        .set(commonHeaders);
      expect(Array.isArray(listBefore.body)).toBe(true);
      const n = listBefore.body.length;

      const suffix = `${Date.now()}`;
      const createdIds: string[] = [];
      for (let i = 0; i < 3; i++) {
        const r = await unauthorizedRequest
          .post(categoriesRoutes.create)
          .set(commonHeaders)
          .send({
            name: `HSCOPE_CAT_${suffix}_${i}`,
            description: `d${i}`,
          });
        expect(r.status).toBe(StatusCodes.CREATED);
        createdIds.push(r.body.id);
      }

      const p1 = await unauthorizedRequest
        .get(`${categoriesRoutes.getAll}?page=1&limit=2`)
        .set(commonHeaders);
      expect(p1.status).toBe(StatusCodes.OK);
      expect(p1.body).toMatchObject({
        page: 1,
        limit: 2,
        total: n + 3,
      });
      expect(Array.isArray(p1.body.data)).toBe(true);
      expect(p1.body.data.length).toBe(2);

      const p2 = await unauthorizedRequest
        .get(`${categoriesRoutes.getAll}?page=2&limit=2`)
        .set(commonHeaders);
      expect(p2.status).toBe(StatusCodes.OK);
      expect(p2.body.total).toBe(n + 3);
      expect(p2.body.data.length).toBeGreaterThanOrEqual(1);

      for (const id of createdIds) {
        await unauthorizedRequest
          .delete(categoriesRoutes.delete(id))
          .set(commonHeaders);
      }
    });

    it('wraps when only limit is present', async () => {
      const res = await unauthorizedRequest
        .get(`${categoriesRoutes.getAll}?limit=5`)
        .set(commonHeaders);
      expect(res.status).toBe(StatusCodes.OK);
      expect(res.body).toMatchObject({
        limit: 5,
        page: 1,
      });
      expect(typeof res.body.total).toBe('number');
      expect(Array.isArray(res.body.data)).toBe(true);
    });

    it('sorts by name ascending', async () => {
      const t = Date.now();
      const rZ = await unauthorizedRequest
        .post(categoriesRoutes.create)
        .set(commonHeaders)
        .send({
          name: `HSCOPE_SORT_Z_${t}`,
          description: 'z',
        });
      const rA = await unauthorizedRequest
        .post(categoriesRoutes.create)
        .set(commonHeaders)
        .send({
          name: `HSCOPE_SORT_A_${t}`,
          description: 'a',
        });
      const idZ = rZ.body.id as string;
      const idA = rA.body.id as string;

      const sorted = await unauthorizedRequest
        .get(`${categoriesRoutes.getAll}?sortBy=name&order=asc`)
        .set(commonHeaders);
      expect(Array.isArray(sorted.body)).toBe(true);
      const idxA = sorted.body.findIndex(
        (c: { id: string }) => c.id === idA,
      );
      const idxZ = sorted.body.findIndex(
        (c: { id: string }) => c.id === idZ,
      );
      expect(idxA).toBeGreaterThanOrEqual(0);
      expect(idxZ).toBeGreaterThanOrEqual(0);
      expect(idxA).toBeLessThan(idxZ);

      await unauthorizedRequest
        .delete(categoriesRoutes.delete(idZ))
        .set(commonHeaders);
      await unauthorizedRequest
        .delete(categoriesRoutes.delete(idA))
        .set(commonHeaders);
    });
  });

  describe('user list', () => {
    it('paginates and sorts by login', async () => {
      const listBefore = await unauthorizedRequest
        .get(usersRoutes.getAll)
        .set(commonHeaders);
      expect(Array.isArray(listBefore.body)).toBe(true);
      const n = listBefore.body.length;

      const suffix = `${Date.now()}`;
      const ids: string[] = [];
      for (const login of [`HSCOPE_U_B_${suffix}`, `HSCOPE_U_A_${suffix}`]) {
        const r = await unauthorizedRequest
          .post(usersRoutes.create)
          .set(commonHeaders)
          .send({ login, password: 'HSCOPE_PW_1' });
        expect(r.status).toBe(StatusCodes.CREATED);
        ids.push(r.body.id);
      }

      const page = await unauthorizedRequest
        .get(
          `${usersRoutes.getAll}?page=1&limit=1&sortBy=login&order=asc`,
        )
        .set(commonHeaders);
      expect(page.status).toBe(StatusCodes.OK);
      expect(page.body.total).toBe(n + 2);
      expect(page.body.data).toHaveLength(1);

      const asc = await unauthorizedRequest
        .get(`${usersRoutes.getAll}?sortBy=login&order=asc`)
        .set(commonHeaders);
      expect(Array.isArray(asc.body)).toBe(true);
      const iA = asc.body.findIndex(
        (u: { id: string }) => u.id === ids[1],
      );
      const iB = asc.body.findIndex(
        (u: { id: string }) => u.id === ids[0],
      );
      expect(iA).toBeLessThan(iB);

      for (const id of ids) {
        await unauthorizedRequest
          .delete(usersRoutes.delete(id))
          .set(commonHeaders);
      }
    });
  });

  describe('article list', () => {
    it('paginates with filter and sortBy title', async () => {
      const listBefore = await unauthorizedRequest
        .get(`${articlesRoutes.getAll}?status=draft`)
        .set(commonHeaders);
      expect(Array.isArray(listBefore.body)).toBe(true);
      const n = listBefore.body.length;

      const suffix = `${Date.now()}`;
      const ids: string[] = [];
      for (let i = 0; i < 2; i++) {
        const r = await unauthorizedRequest
          .post(articlesRoutes.create)
          .set(commonHeaders)
          .send({
            title: `HSCOPE_ART_${suffix}_${i}`,
            content: 'c',
            status: 'draft',
            authorId: null,
            categoryId: null,
            tags: [],
          });
        expect(r.status).toBe(StatusCodes.CREATED);
        ids.push(r.body.id);
      }

      const p = await unauthorizedRequest
        .get(
          `${articlesRoutes.getAll}?status=draft&page=1&limit=1&sortBy=title&order=asc`,
        )
        .set(commonHeaders);
      expect(p.status).toBe(StatusCodes.OK);
      expect(p.body).toMatchObject({ page: 1, limit: 1 });
      expect(p.body.total).toBeGreaterThanOrEqual(n + 2);
      expect(p.body.data).toHaveLength(1);

      for (const id of ids) {
        await unauthorizedRequest
          .delete(articlesRoutes.delete(id))
          .set(commonHeaders);
      }
    });
  });

  describe('comment list', () => {
    let articleId: string;

    beforeAll(async () => {
      const r = await unauthorizedRequest
        .post(articlesRoutes.create)
        .set(commonHeaders)
        .send({
          title: `HSCOPE_ART_FOR_COMMENTS_${Date.now()}`,
          content: 'c',
          status: 'draft',
          authorId: null,
          categoryId: null,
          tags: [],
        });
      expect(r.status).toBe(StatusCodes.CREATED);
      articleId = r.body.id;
    });

    afterAll(async () => {
      if (articleId) {
        await unauthorizedRequest
          .delete(articlesRoutes.delete(articleId))
          .set(commonHeaders);
      }
    });

    it('returns array without pagination when only articleId is set', async () => {
      const res = await unauthorizedRequest
        .get(commentsRoutes.getByArticle(articleId))
        .set(commonHeaders);
      expect(res.status).toBe(StatusCodes.OK);
      expect(Array.isArray(res.body)).toBe(true);
    });

    it('paginates comments for one article', async () => {
      const commentIds: string[] = [];
      for (let i = 0; i < 3; i++) {
        const r = await unauthorizedRequest
          .post(commentsRoutes.create)
          .set(commonHeaders)
          .send({
            content: `HSCOPE_C_${i}`,
            articleId,
            authorId: null,
          });
        expect(r.status).toBe(StatusCodes.CREATED);
        commentIds.push(r.body.id);
      }

      const p1 = await unauthorizedRequest
        .get(
          `/comment?articleId=${articleId}&page=1&limit=2&sortBy=content&order=asc`,
        )
        .set(commonHeaders);
      expect(p1.status).toBe(StatusCodes.OK);
      expect(p1.body).toMatchObject({
        page: 1,
        limit: 2,
        total: 3,
      });
      expect(p1.body.data).toHaveLength(2);

      const p2 = await unauthorizedRequest
        .get(`/comment?articleId=${articleId}&page=2&limit=2`)
        .set(commonHeaders);
      expect(p2.status).toBe(StatusCodes.OK);
      expect(p2.body.total).toBe(3);
      expect(p2.body.data).toHaveLength(1);

      for (const id of commentIds) {
        await unauthorizedRequest
          .delete(commentsRoutes.delete(id))
          .set(commonHeaders);
      }
    });
  });
});
