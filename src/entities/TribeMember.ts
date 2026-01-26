import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn } from "typeorm";
import { Tribe } from "./Tribe";
import { User } from "./User";

@Entity()
export class TribeMember {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  tribeId: number;

  @Column()
  userId: number;

  @ManyToOne(() => Tribe)
  @JoinColumn({ name: 'tribeId' })
  tribe: Tribe;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'userId' })
  user: User;
}