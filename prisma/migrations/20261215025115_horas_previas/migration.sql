BEGIN TRY

BEGIN TRAN;

-- AlterTable
ALTER TABLE [dbo].[User] ADD [minutosPrevios] INT NOT NULL CONSTRAINT [User_minutosPrevios_df] DEFAULT 0,
[minutosPreviosEditadoEn] DATETIME2,
[minutosPreviosEditadoPorId] NVARCHAR(1000);

-- AddForeignKey
ALTER TABLE [dbo].[User] ADD CONSTRAINT [User_minutosPreviosEditadoPorId_fkey] FOREIGN KEY ([minutosPreviosEditadoPorId]) REFERENCES [dbo].[Admin]([id]) ON DELETE NO ACTION ON UPDATE NO ACTION;

COMMIT TRAN;

END TRY
BEGIN CATCH

IF @@TRANCOUNT > 0
BEGIN
    ROLLBACK TRAN;
END;
THROW

END CATCH
