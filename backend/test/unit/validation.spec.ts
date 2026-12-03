import { BadRequestException } from '@nestjs/common';
import { IsOptional, IsString } from 'class-validator';
import { AppValidationPipe, StrictFields, isStrictDto } from '../../src/common/validation';
import { CategoryDto } from '../../src/modules/categories/category.dto';
import { CreatePurchaseDto } from '../../src/modules/purchases/purchases.dto';
import { RegisterDto } from '../../src/modules/auth/dto/register.dto';

class OpenDto {
  @IsString() name: string;
  @IsOptional() @IsString() note?: string;
}
@StrictFields()
class ClosedDto {
  @IsString() name: string;
}

describe('AppValidationPipe — liste blanche des champs', () => {
  const pipe = new AppValidationPipe();
  const body = (metatype: unknown) => ({ type: 'body' as const, metatype: metatype as never, data: '' });

  it('DTO ordinaire : les champs non déclarés sont retirés en silence', async () => {
    const out = await pipe.transform({ name: 'A', note: 'n', userId: 99, id: 1, createdAt: '2000-01-01' }, body(OpenDto));
    expect(out).toEqual(Object.assign(new OpenDto(), { name: 'A', note: 'n' }));
  });

  it('DTO @StrictFields : un champ en trop est refusé (400)', async () => {
    expect(isStrictDto(ClosedDto)).toBe(true);
    await expect(pipe.transform({ name: 'A', role: 'admin' }, body(ClosedDto))).rejects.toBeInstanceOf(BadRequestException);
    await expect(pipe.transform({ name: 'A' }, body(ClosedDto))).resolves.toMatchObject({ name: 'A' });
  });

  it('inscription : liste fermée (rôle, modules… refusés)', async () => {
    expect(isStrictDto(RegisterDto)).toBe(true);
  });

  it('achat et catégorie : seuls les champs du formulaire passent', async () => {
    const p = await pipe.transform({ productId: '12', quantity: '2', unitPrice: '3,5', total: 1, posSessionId: 7, ticketNumber: 'X', userId: 9 }, body(CreatePurchaseDto));
    expect(p).toEqual(Object.assign(new CreatePurchaseDto(), { productId: 12, quantity: 2, unitPrice: 3.5 }));
    const c = await pipe.transform({ name: '  Boissons ', userId: 9, id: 3 }, body(CategoryDto));
    expect(c).toEqual(Object.assign(new CategoryDto(), { name: 'Boissons' }));
  });

  it('les types primitifs et les corps sans DTO ne sont pas touchés', async () => {
    await expect(pipe.transform('42', { type: 'param', metatype: String, data: 'id' })).resolves.toBe('42');
    const raw = { anything: 1 };
    await expect(pipe.transform(raw, { type: 'body', metatype: Object, data: '' })).resolves.toBe(raw);
  });
});
