import { checkDbConnection } from '@/db/client';

export const healthRepository = {
  async ping(): Promise<boolean> {
    return checkDbConnection();
  },
};
