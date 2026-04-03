import { Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { InMemoryStore, StoredCategory } from '../database/in-memory.store';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

@Injectable()
export class CategoryService {
  constructor(private readonly store: InMemoryStore) {}

  findAll(): StoredCategory[] {
    return [...this.store.categories.values()];
  }

  findOne(id: string): StoredCategory {
    const category = this.store.categories.get(id);
    if (!category) {
      throw new NotFoundException();
    }
    return category;
  }

  create(dto: CreateCategoryDto): StoredCategory {
    const category: StoredCategory = {
      id: randomUUID(),
      name: dto.name,
      description: dto.description,
    };
    this.store.categories.set(category.id, category);
    return category;
  }

  update(id: string, dto: UpdateCategoryDto): StoredCategory {
    const category = this.store.categories.get(id);
    if (!category) {
      throw new NotFoundException();
    }
    category.name = dto.name;
    category.description = dto.description;
    return category;
  }

  remove(id: string): void {
    const category = this.store.categories.get(id);
    if (!category) {
      throw new NotFoundException();
    }

    for (const article of this.store.articles.values()) {
      if (article.categoryId === id) {
        article.categoryId = null;
        article.updatedAt = Date.now();
      }
    }

    this.store.categories.delete(id);
  }
}
