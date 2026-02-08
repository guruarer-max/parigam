import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn } from "typeorm";
import { User } from "./User";
import { Tribe } from "./Tribe";
import { Trip } from "./Trip";

@Entity()
export class Message {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  senderId: number;

  @Column({ nullable: true })
  receiverId: number;

  @Column({ nullable: true })
  tribeId: number;

  @Column({ nullable: true })
  tripId: number;

  @Column({ nullable: true })
  content: string;

  @Column({ nullable: true })
  fileUrl: string;

  @Column({ nullable: true })
  fileName: string;

  @Column({ nullable: true })
  fileType: string;

  @Column({ type: 'timestamp with time zone', nullable: false, default: () => 'NOW()' })
  createdAt: Date;

  @Column({ type: 'simple-array', default: '' })
  readBy: string[];

  @ManyToOne(() => User)
  @JoinColumn({ name: 'senderId' })
  sender: User;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'receiverId' })
  receiver: User;

  @ManyToOne(() => Tribe, { nullable: true })
  @JoinColumn({ name: 'tribeId' })
  tribe: Tribe;

  @ManyToOne(() => Trip, { nullable: true })
  @JoinColumn({ name: 'tripId' })
  trip: Trip;
}