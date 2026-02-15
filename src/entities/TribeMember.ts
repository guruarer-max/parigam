import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, Index } from "typeorm";
import { Tribe } from "./Tribe";
import { User } from "./User";

@Entity()
@Index(['userId'])
@Index(['tribeId'])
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