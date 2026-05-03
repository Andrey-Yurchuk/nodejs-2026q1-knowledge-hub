import {
  ArticleStatus,
  PrismaClient,
  UserRole,
} from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

const SALT_ROUNDS = 10;

async function main() {
  await prisma.comment.deleteMany();
  await prisma.article.deleteMany();
  await prisma.category.deleteMany();
  await prisma.tag.deleteMany();
  await prisma.revokedRefreshToken.deleteMany();
  await prisma.user.deleteMany();

  const admin = await prisma.user.create({
    data: {
      login: 'seed_admin',
      password: await bcrypt.hash('seed_admin_pass', SALT_ROUNDS),
      role: UserRole.admin,
    },
  });

  const editor = await prisma.user.create({
    data: {
      login: 'seed_editor',
      password: await bcrypt.hash('seed_editor_pass', SALT_ROUNDS),
      role: UserRole.editor,
    },
  });

  const catTech = await prisma.category.create({
    data: { name: 'Technology', description: 'Tech articles' },
  });
  const catLife = await prisma.category.create({
    data: { name: 'Lifestyle', description: 'Life topics' },
  });
  const catNews = await prisma.category.create({
    data: { name: 'News', description: 'News digest' },
  });

  const tagNames = ['nodejs', 'nestjs', 'docker', 'prisma', 'typescript'];
  for (const name of tagNames) {
    await prisma.tag.create({ data: { name } });
  }

  const a1 = await prisma.article.create({
    data: {
      title: 'Getting started with Nest',
      content: 'NestJS introduction.',
      status: ArticleStatus.published,
      authorId: admin.id,
      categoryId: catTech.id,
      tags: {
        connectOrCreate: [
          { where: { name: 'nestjs' }, create: { name: 'nestjs' } },
          { where: { name: 'typescript' }, create: { name: 'typescript' } },
        ],
      },
    },
  });

  const a2 = await prisma.article.create({
    data: {
      title: 'Docker basics',
      content: 'Containers explained.',
      status: ArticleStatus.draft,
      authorId: editor.id,
      categoryId: catTech.id,
      tags: {
        connectOrCreate: [
          { where: { name: 'docker' }, create: { name: 'docker' } },
          { where: { name: 'nodejs' }, create: { name: 'nodejs' } },
        ],
      },
    },
  });

  const a3 = await prisma.article.create({
    data: {
      title: 'Prisma ORM tips',
      content: 'Schema and migrations.',
      status: ArticleStatus.archived,
      authorId: admin.id,
      categoryId: catNews.id,
      tags: {
        connectOrCreate: [
          { where: { name: 'prisma' }, create: { name: 'prisma' } },
          { where: { name: 'typescript' }, create: { name: 'typescript' } },
        ],
      },
    },
  });

  const a4 = await prisma.article.create({
    data: {
      title: 'Healthy habits',
      content: 'Daily routines.',
      status: ArticleStatus.published,
      authorId: editor.id,
      categoryId: catLife.id,
      tags: {
        connectOrCreate: [],
      },
    },
  });

  const a5 = await prisma.article.create({
    data: {
      title: 'Weekly roundup',
      content: 'Top stories.',
      status: ArticleStatus.published,
      authorId: null,
      categoryId: catNews.id,
      tags: {
        connectOrCreate: [
          { where: { name: 'nodejs' }, create: { name: 'nodejs' } },
          { where: { name: 'docker' }, create: { name: 'docker' } },
          { where: { name: 'prisma' }, create: { name: 'prisma' } },
        ],
      },
    },
  });

  await prisma.comment.create({
    data: {
      content: 'Great overview!',
      articleId: a1.id,
      authorId: editor.id,
    },
  });
  await prisma.comment.create({
    data: {
      content: 'Thanks for sharing.',
      articleId: a1.id,
      authorId: admin.id,
    },
  });
  await prisma.comment.create({
    data: {
      content: 'Waiting for part two.',
      articleId: a2.id,
      authorId: null,
    },
  });
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
