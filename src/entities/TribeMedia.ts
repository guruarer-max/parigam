import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn } from "typeorm";
import { Tribe } from "./Tribe";
import { Trip } from "./Trip";
import { User } from "./User";

@Entity()
export class TribeMedia {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  tribeId: number;

  @Column({ nullable: true })
  tripId: number;

  @Column({ nullable: true })
  uploadedBy: number;

  @Column()
  fileKey: string;

  @Column()
  fileUrl: string;

  @Column()
  fileType: string;

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  uploadedAt: Date;

  @ManyToOne(() => Tribe)
  @JoinColumn({ name: 'tribeId' })
  tribe: Tribe;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'uploadedBy' })
  uploader: User;
}
