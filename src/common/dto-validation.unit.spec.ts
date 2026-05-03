import { validate } from 'class-validator';
import { describe, it, expect } from 'vitest';
import { CreateArticleDto } from '../article/dto/create-article.dto';
import { SignupDto } from '../auth/dto/signup.dto';
import { UserRole } from './enums/user-role.enum';
import { CreateUserDto } from '../user/dto/create-user.dto';

describe('DTO validation (class-validator)', () => {
  it('CreateUserDto fails when required fields missing', async () => {
    const dto = new CreateUserDto();
    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
  });

  it('CreateUserDto fails on invalid enum role', async () => {
    const dto = new CreateUserDto();
    dto.login = 'a';
    dto.password = 'b';
    (dto as { role: string }).role = 'superuser';
    const errors = await validate(dto);
    expect(errors.some((e) => e.property === 'role')).toBe(true);
  });

  it('CreateUserDto passes for valid payload', async () => {
    const dto = new CreateUserDto();
    dto.login = 'user1';
    dto.password = 'secret';
    dto.role = UserRole.EDITOR;
    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('SignupDto fails when password empty', async () => {
    const dto = new SignupDto();
    dto.login = 'u';
    dto.password = '';
    const errors = await validate(dto);
    expect(errors.length).toBeGreaterThan(0);
  });

  it('SignupDto passes when valid', async () => {
    const dto = new SignupDto();
    dto.login = 'u';
    dto.password = 'p';
    expect(await validate(dto)).toHaveLength(0);
  });

  it('CreateArticleDto fails on invalid status enum', async () => {
    const dto = new CreateArticleDto();
    dto.title = 't';
    dto.content = 'c';
    (dto as { status: string }).status = 'deleted';
    const errors = await validate(dto);
    expect(errors.some((e) => e.property === 'status')).toBe(true);
  });

  it('CreateArticleDto fails when title missing', async () => {
    const dto = new CreateArticleDto();
    dto.content = 'c';
    const errors = await validate(dto);
    expect(errors.some((e) => e.property === 'title')).toBe(true);
  });
});
