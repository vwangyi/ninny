# git命令


## 常用git命令
```sh 
# 克隆仓库
git clone -b 分支名 远程地址
git clone -b master http:xx 
git clone -b main http:xx 

# 新建分支
git checkout -b 新分支名 # 基于当前分支 创建新分支 并切换到新分支 
git branch 新分支名 # 基于当前分支 创建新分支 但不切换到新分支
git checkout 分支名 # 切换到指定分支
git checkout -b dev origin/dev # 新建本地dev分支和远程dev分支保持一致 
 
# 查看分支
git branch -all # 查看所有分支 git branch -a 简写
git log --graph --pretty=oneline --abbrev-commit --all  # 查看分支合并图
 
# 删除分支  
git branch -d 分支名 # 删除本地分支 （会做是否合并检查）
git branch -D 分支名 # 强制删除本地分支 （不做是否合并检查 强制删除 （少用））
git push origin --delete 分支名 # 删除远程分支  git push origin --delete image-1
git branch -dr origin/远程分支名 # 删除追踪分支 （只是删除了本地分支和远程分支的关联 并没有删除本地和远程的分支）



git push # 提交当前分支和代码 到远程
```

```sh 
git add . # 把 代码 从 工作区 放到 暂存区
git restore --staged file.txt  # 把代码 从 暂存区 回退到 工作区 
git commit # 从暂存区 到 本地仓库
git reset --soft HEAD~1 # 从本地仓库 回到 暂存区
git reset HEAD~1 # 从本地仓库 回到 工作区 
git reset --hard HEAD~1 # 非常危险 丢失改动
```
## git项目分支 
```sh 
- main分支： 和生产环境一致

- hotfix分支: 当生产环境出现问题 单独基于main分支拉取hotfix分支 fix后 合并到 main分支 

- dev分支: 从main分支 基于main分支拉取dev分支 （每天都要 拉取main分支）

- 6月功能分支：基于dev分支拉取6月功能分支 合并到dev分支 
- 小功能1分支：基于6月功能分支拉取小功能1分支 合并到6月功能分支
- 小功能2分支：基于6月功能分支拉取小功能2分支 合并到6月功能分支

- 7月功能分支：基于dev分支拉取7月功能分支 合并到dev分支 
- 小功能1分支：基于7月功能分支拉取小功能1分支 合并到7月功能分支
- 小功能2分支：基于7月功能分支拉取小功能2分支 合并到7月功能分支

- 分支负责人负责 当前分支和上游分支的同步  上游有更新需要git pull  当前有更新需要 git merge 到上游分支
```


 


重要：本地有修改 不能直接git pull 或 svn update  因为会覆盖本地的，必须先add commit 但不push推送 先pull 在 push 


 # git
- https://mp.weixin.qq.com/s/TLZnGJJ5b3xuC7vUe5eIhw

 

## git 和 svn 
```shell
# git命令 克隆指定分支
git clone -b dev 地址

# git 提交代码
git add .  # 把工作区 添加到 暂存区
git commit -m "你的提交日志信息"
git push origin main 

# git 拉取代码
git pull origin main

# git 查看状态
git status 
```

## 拉取远程的新建分支
```sh
## 不推荐使用git pull 拉取远程的新建分支 
git fetch origin # origin是默认仓库名 可以省略


git pull 等于 git fetch + get merge 
```


## git 
## git 回滚
```javascript

1 获取 commit 哈希值
使用 git log 查看所有提交的详细信息。
使用 git log --oneline 查看简化版本的提交历史，获取 commit ID 和提交信息。
使用 git log <file_name> 查看特定文件的提交历史。

2 使用 git reset（会修改历史记录）
// 硬回滚  这种方法会将 HEAD 移动到指定的 commit，并且清除工作区和暂存区的所有更改。所有本地未提交的修改都会丢失。
git reset --hard 8485ca24fa0bea941e78ef222059d09fa165e348

// 软回滚  这会将 HEAD 移动到 <commit_id>，但是保留工作区中的修改，并且暂存区（staging area）也不会被清除。这意味着你可以稍后选择提交这些修改。
git reset --soft <commit_id>

// 软硬混合回滚 这种方法会将 HEAD 移动到指定的 commit，并且重置暂存区的内容，但保留工作区的更改。也就是说，已暂存的更改会被撤销，但文件内容依然保留在工作区。
git reset --mixed <commit_id>


3 使用 git checkout（不修改历史记录）

4 使用 git revert（保留历史记录，适合多人协作）
```





## 文件状态

通过 git status 查看文件状态，
文件状态有 untracked（未跟踪）→ modified（已改）→ staged（已暂存）→ committed（已提交）

## 
工作区
暂存区
本地仓库
远程仓库


## 上游分支
上游分支往往指的是远程同名分支，而不是父分支。git没有父分支概念，基于a分支创建b分支，a就是b的父分支。

## 配置
```sh
git config --global fetch.prune true
# 设置后，你每次执行普通的git fetch或git pull时，Git都会自动移除本地失效的远程引用。
```