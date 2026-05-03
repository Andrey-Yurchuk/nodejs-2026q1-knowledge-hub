import { Injectable } from '@nestjs/common';
import { NotFoundError } from '../common/errors';
import { PrismaService } from '../database/prisma.service';
import { StoredCategory } from '../database/stored-entities';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

@Injectable()
export class CategoryService {
  constructor(private readonly prisma: PrismaService) {}

  private toStored(row: {
    id: string;
    name: string;
    description: string;
  }): StoredCategory {
    return {
      id: row.id,
      name: row.name,
      description: row.description,
    };
  }

  async findAll(): Promise<StoredCategory[]> {
    const rows = await this.prisma.category.findMany({
      orderBy: { id: 'asc' },
    });
    return rows.map((c) => this.toStored(c));
  }

  async findOne(id: string): Promise<StoredCategory> {
    const category = await this.prisma.category.findUnique({ where: { id } });
    if (!category) {
      throw new NotFoundError();
    }
    return this.toStored(category);
  }

  async create(dto: CreateCategoryDto): Promise<StoredCategory> {
    const category = await this.prisma.category.create({
      data: { name: dto.name, description: dto.description },
    });
    return this.toStored(category);
  }

  async update(id: string, dto: UpdateCategoryDto): Promise<StoredCategory> {
    try {
      const category = await this.prisma.category.update({
        where: { id },
        data: { name: dto.name, description: dto.description },
      });
      return this.toStored(category);
    } catch {
      throw new NotFoundError();
    }
  }

  async remove(id: string): Promise<void> {
    try {
      await this.prisma.category.delete({ where: { id } });
    } catch {
      throw new NotFoundError();
    }
  }
}
