import { prisma } from "@/lib/prisma";

export class UserRepository {
  async findById(id: string) {
    return prisma.user.findUnique({
      where: { id },
    });
  }

  async findByClerkId(clerkId: string) {
    return prisma.user.findUnique({
      where: { clerkId },
    });
  }

  async createUser(data: { clerkId: string; email: string; name?: string }) {
    return prisma.user.create({
      data,
    });
  }
}

export const userRepository = new UserRepository();
