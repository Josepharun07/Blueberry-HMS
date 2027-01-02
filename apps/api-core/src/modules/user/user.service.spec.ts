import { NotFoundException } from '@nestjs/common';
import { UserRole } from '../../common/enums/user-role.enum';
import { UserService } from './user.service';

describe('UserService property scope', () => {
  const propertyId = 'property-1';
  let users: {
    find: jest.Mock;
    findOne: jest.Mock;
  };
  let service: UserService;

  beforeEach(() => {
    users = {
      find: jest.fn().mockResolvedValue([]),
      findOne: jest.fn(),
    };
    service = new UserService(
      users as never,
      { client: {} } as never,
      { audit: jest.fn() } as never,
    );
  });

  it('lists only staff assigned to the active property', async () => {
    await service.findAll(propertyId);
    expect(users.find).toHaveBeenCalledWith({
      where: { propertyId },
      order: { createdAt: 'DESC' },
    });

    await service.findByRole(UserRole.FRONT_DESK, propertyId);
    expect(users.find).toHaveBeenCalledWith({
      where: { role: UserRole.FRONT_DESK, status: 'ACTIVE', propertyId },
      order: { firstName: 'ASC' },
    });
  });

  it('hides a staff account that belongs to another property', async () => {
    users.findOne.mockResolvedValue({ id: 'user-2', propertyId: 'property-2' });
    await expect(service.findOneInProperty('user-2', propertyId)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('lets a staff member edit only their own details', async () => {
    await expect(service.updateSelf('user-2', { firstName: 'Meera' }, {
      id: 'user-1',
      role: UserRole.FRONT_DESK,
      propertyId,
    })).rejects.toMatchObject({ name: 'ForbiddenException' });
  });
});
