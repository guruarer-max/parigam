import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn } from "typeorm";
import { Tribe } from "./Tribe";
import { Trip } from "./Trip";
import { User } from "./User";

@Entity()
export class Expense {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  description: string;

  @Column('decimal', { precision: 10, scale: 2 })
  amount: number;

  @Column()
  date: string;

  @ManyToOne(() => Tribe)
  @JoinColumn({ name: 'tribeId' })
  tribe: Tribe;

  @Column({ nullable: true })
  tribeId: number | null;

  @ManyToOne(() => Trip, { nullable: true })
  @JoinColumn({ name: 'tripId' })
  trip: Trip;

  @Column({ nullable: true })
  tripId: number | null;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'payerId' })
  payer: User;

  @Column()
  payerId: number;

  @Column('text', { nullable: true })
  participants: string | number[]; // Store as JSON string

  @Column({ type: 'text', nullable: true, default: null })
  settledDate: string | null; // Date when this expense was settled
}