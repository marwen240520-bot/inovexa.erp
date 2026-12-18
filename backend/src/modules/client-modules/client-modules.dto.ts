import { IsOptional } from 'class-validator';
import { Flag } from '../../common/dto';

/** Modules ouverts à une société (liste fermée : celle que le service accepte). */
export class ClientModulesDto {
  @IsOptional() @Flag('dashboard') dashboard?: boolean;
  @IsOptional() @Flag('products') products?: boolean;
  @IsOptional() @Flag('categories') categories?: boolean;
  @IsOptional() @Flag('stock') stock?: boolean;
  @IsOptional() @Flag('sales') sales?: boolean;
  @IsOptional() @Flag('purchases') purchases?: boolean;
  @IsOptional() @Flag('orders') orders?: boolean;
  @IsOptional() @Flag('clients') clients?: boolean;
  @IsOptional() @Flag('suppliers') suppliers?: boolean;
  @IsOptional() @Flag('invoices') invoices?: boolean;
  @IsOptional() @Flag('hr') hr?: boolean;
  @IsOptional() @Flag('finance') finance?: boolean;
  @IsOptional() @Flag('logistics') logistics?: boolean;
  @IsOptional() @Flag('ai') ai?: boolean;
  @IsOptional() @Flag('reports') reports?: boolean;
  @IsOptional() @Flag('analytics') analytics?: boolean;
  @IsOptional() @Flag('profile') profile?: boolean;
  @IsOptional() @Flag('settings') settings?: boolean;
}
