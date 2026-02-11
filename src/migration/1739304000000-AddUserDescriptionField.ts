import type { MigrationInterface, QueryRunner } from "typeorm";

export class AddUserDescriptionField1739304000000 implements MigrationInterface {
    name = 'AddUserDescriptionField1739304000000'

    public async up(queryRunner: QueryRunner): Promise<void> {
        // Check if column already exists
        const columnExists = await queryRunner.hasColumn("user", "description");
        if (!columnExists) {
            await queryRunner.query(`ALTER TABLE "user" ADD "description" text`);
            console.log('Migration: Added "description" column to "user" table');
        } else {
            console.log('Migration: "description" column already exists in "user" table');
        }
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        const columnExists = await queryRunner.hasColumn("user", "description");
        if (columnExists) {
            await queryRunner.query(`ALTER TABLE "user" DROP COLUMN "description"`);
        }
    }
}
