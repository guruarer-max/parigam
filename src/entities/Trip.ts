import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn } from "typeorm";
import { Tribe } from "./Tribe";
import { User } from "./User";

@Entity()
export class Trip {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  name: string;

  @Column({ nullable: true })
  description: string;

  @Column({ nullable: true })
  source: string;

  @Column({ nullable: true })
  destination: string;

  @Column({ nullable: true })
  startDate: string;

  @Column({ nullable: true })
  endDate: string;

  @ManyToOne(() => Tribe)
  @JoinColumn({ name: 'tribeId' })
  tribe: Tribe;

  @Column()
  tribeId: number;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'creatorId' })
  creator: User;

  @Column()
  creatorId: number;

  @Column('text', { nullable: true })
  participants: string; // Store as JSON string of user IDs

  @Column({ default: false })
  isDeleted: boolean; // Soft delete flag

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  createdAt: Date;

  @Column('double precision', { nullable: true })
  latitude: number;

  @Column('double precision', { nullable: true })
  longitude: number;

  @Column({ nullable: true })
  location: string;
}
