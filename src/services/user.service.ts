import { userRepository } from "../repositories/user.repository";

export class UserService {
  async getOrCreateUser(clerkId: string, email: string, name?: string) {
    let user = await userRepository.findByClerkId(clerkId);
    if (!user) {
      user = await userRepository.createUser({ clerkId, email, name });
    }
    return user;
  }
}

export const userService = new UserService();
