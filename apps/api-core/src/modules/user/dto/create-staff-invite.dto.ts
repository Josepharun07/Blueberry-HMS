import { IsEmail, IsEnum, IsString, IsUrl, MaxLength, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { UserRole } from '../../../common/enums/user-role.enum';

export class CreateStaffInviteDto {
  @ApiProperty({ example: 'staff@example.com' })
  @IsEmail()
  @MaxLength(100)
  email: string;

  @ApiProperty({ example: 'Meera' })
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  firstName: string;

  @ApiProperty({ example: 'Nair' })
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  lastName: string;

  @ApiProperty({ enum: UserRole, example: UserRole.FRONT_DESK })
  @IsEnum(UserRole)
  role: UserRole;

  @ApiProperty({ example: 'https://app.blueberryhillsmunnar.in/auth/callback' })
  @IsUrl({ require_tld: false })
  @MaxLength(300)
  redirectTo: string;
}
