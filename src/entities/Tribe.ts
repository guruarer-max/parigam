import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, OneToMany, JoinColumn, Index } from "typeorm";
import { User } from "./User";
import { TribeMember } from "./TribeMember";

@Entity()
@Index(['creatorId'])
export class Tribe {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  name: string;

  @Column()
  creatorId: number;

  @Column({ nullable: true })
  description: string;

  @Column({ nullable: true })
  endDate: string;

  @Column({ nullable: true })
  coverPhotoUrl: string;

  @Column({ nullable: true })
  coverPhotoKey: string;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'creatorId' })
  creator: User;

  @OneToMany(() => TribeMember, member => member.tribe)
  members: TribeMember[];
}