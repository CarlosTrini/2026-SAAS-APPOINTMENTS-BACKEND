import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

@Entity({ name: 'client_tags' })
@Index('idx_client_tags_tag', ['tagId'])
@Index('idx_client_tags_org_client', ['organizationId', 'clientId'])
export class ClientTagEntity {
  @PrimaryColumn({ name: 'client_id', type: 'char', length: 36 })
  clientId: string;

  @PrimaryColumn({ name: 'tag_id', type: 'char', length: 36 })
  tagId: string;

  @Column({ name: 'organization_id', type: 'char', length: 36 })
  organizationId: string;
}
