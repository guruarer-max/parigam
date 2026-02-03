import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, CreateDateColumn } from 'typeorm';
import { User } from './User';

@Entity()
export class Friend {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  userId1: number;

  @Column()
  userId2: number;

  @ManyToOne(() => User, user => user.friends)
  user1: User;

  @ManyToOne(() => User)
  user2: User;

  @CreateDateColumn()
  createdAt: Date;
}
