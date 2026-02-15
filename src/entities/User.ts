import { Entity, PrimaryGeneratedColumn, Column, OneToMany, Index } from "typeorm";
import { FriendRequest } from "./FriendRequest";
import { Friend } from "./Friend";

@Entity()
@Index(['name'])
export class User {
    @Column({ type: 'text', nullable: true })
    description?: string;
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  name: string;

  @Column({ unique: true })
  email: string;

  @Column({ unique: true, nullable: true })
  phoneNumber?: string;

  @Column()
  password: string;

  @Column({ type: 'decimal', precision: 10, scale: 8, nullable: true })
  latitude: number;

  @Column({ type: 'decimal', precision: 11, scale: 8, nullable: true })
  longitude: number;

  @Column({ nullable: true })
  profilePhotoUrl: string;

  @Column({ nullable: true })
  profilePhotoKey?: string;

  @Column({ type: 'text', nullable: true })
  profilePhotoBase64?: string;

  @Column({ nullable: true })
  emailOtp?: string;

  @Column({ type: 'timestamp', nullable: true })
  otpExpiry?: Date;

  @Column({ default: false })
  isEmailVerified: boolean;

  @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
  createdAt: Date;

  @Column({ nullable: true })
  passwordResetToken?: string;

  @Column({ type: 'timestamp', nullable: true })
  passwordResetExpiry?: Date;

  @Column({ nullable: true, unique: true })
  firebaseUid?: string;
  @Column({ type: 'date', nullable: true })
  dateOfBirth?: Date;

  @Column({ nullable: true })
  addressLine1?: string;

  @Column({ nullable: true })
  addressLine2?: string;

  @Column({ nullable: true })
  city?: string;

  @Column({ nullable: true })
  state?: string;

  @Column({ nullable: true })
  pincode?: string;

  @Column({ default: false })
  privacyPhoto: boolean;

  @Column({ default: false })
  privacyItinerary: boolean;

  @Column({ default: false })
  privacyComments: boolean;

  @Column({ default: false })
  privacyUserListing: boolean;

  @OneToMany(() => FriendRequest, fr => fr.sender)
  sentFriendRequests: FriendRequest[];

  @OneToMany(() => FriendRequest, fr => fr.receiver)
  receivedFriendRequests: FriendRequest[];

  @OneToMany(() => Friend, f => f.user1)
  friends: Friend[];
}